import { Prisma } from '../../../generated/prisma/client'
import { FunctionError } from './functionError'
import type { SaveHistoryInput } from './historyRequest'
import { mapQuizSessionToHistory, type QuizSessionWithAnswers } from './historyMapper'
import { prisma } from './prisma'

type RevisionForAnswer = {
  id: string
  questionId: number
  themeCode: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  questionText: string
  choices: Prisma.JsonValue
  correctAnswerIndex: number
  explanation: string
  wrongChoiceExplanations: Prisma.JsonValue
}

// DBから読むJsonValueと保存用InputJsonValueではnullの扱いが異なるため、
// スナップショットへ含める値を再帰的に保存用の型へ変換します。
const toInputJsonValue = (value: Prisma.JsonValue): Prisma.InputJsonValue | null => {
  if (value === null || typeof value !== 'object') {
    return value
  }

  if (Array.isArray(value)) {
    return value.map(toInputJsonValue)
  }

  const inputEntries = Object.entries(value).map(
    ([key, nestedValue]): [string, Prisma.InputJsonValue | null] => {
      if (nestedValue === undefined) {
        throw new Error('DBから取得したJSON値にundefinedが含まれています。')
      }

      return [key, toInputJsonValue(nestedValue)]
    },
  )

  return Object.fromEntries(inputEntries)
}

const getRevisionsByQuestionId = async (
  input: SaveHistoryInput,
): Promise<Map<number, RevisionForAnswer>> => {
  const revisionIds = input.answers.flatMap((answer) =>
    answer.revisionId ? [answer.revisionId] : [],
  )

  const providedRevisions =
    revisionIds.length > 0
      ? await prisma.questionRevision.findMany({
          where: {
            id: {
              in: revisionIds,
            },
          },
        })
      : []

  const revisionsById = new Map(providedRevisions.map((revision) => [revision.id, revision]))
  const questionIdsWithoutRevision = input.answers.flatMap((answer) =>
    answer.revisionId ? [] : [answer.questionId],
  )

  const currentQuestions =
    questionIdsWithoutRevision.length > 0
      ? await prisma.question.findMany({
          where: {
            id: {
              in: questionIdsWithoutRevision,
            },
            status: 'published',
          },
          include: {
            currentRevision: true,
          },
        })
      : []

  const currentRevisionsByQuestionId = new Map(
    currentQuestions.map((question) => [question.id, question.currentRevision]),
  )
  const revisionsByQuestionId = new Map<number, RevisionForAnswer>()

  for (const answer of input.answers) {
    const revision = answer.revisionId
      ? revisionsById.get(answer.revisionId)
      : currentRevisionsByQuestionId.get(answer.questionId)

    if (!revision || revision.questionId !== answer.questionId) {
      throw new FunctionError('QUESTION_NOT_FOUND')
    }

    revisionsByQuestionId.set(answer.questionId, revision)
  }

  return revisionsByQuestionId
}

export const listQuizHistories = async (userId: string) => {
  const sessions = await prisma.quizSession.findMany({
    where: {
      userId,
    },
    orderBy: {
      completedAt: 'desc',
    },
    include: {
      answers: {
        orderBy: {
          order: 'asc',
        },
      },
    },
  })

  return sessions.map(mapQuizSessionToHistory)
}

export const saveQuizHistory = async (userId: string, input: SaveHistoryInput) => {
  // 保存完了後の再送では、同じ回答を二重登録せず保存済み結果を返します。
  const savedSession = await prisma.quizSession.findFirst({
    where: {
      id: input.sessionId,
      userId,
    },
    include: {
      answers: {
        orderBy: {
          order: 'asc',
        },
      },
    },
  })

  if (savedSession) {
    return {
      statusCode: 200,
      history: mapQuizSessionToHistory(savedSession),
    }
  }

  const revisionsByQuestionId = await getRevisionsByQuestionId(input)
  const answerRows: Prisma.QuizAnswerCreateWithoutSessionInput[] = input.answers.map((answer) => {
    const revision = revisionsByQuestionId.get(answer.questionId)

    if (!revision) {
      throw new FunctionError('QUESTION_NOT_FOUND')
    }

    const isCorrect = answer.selectedAnswerIndex === revision.correctAnswerIndex
    const snapshot: Prisma.InputJsonObject = {
      id: revision.questionId,
      revisionId: revision.id,
      theme: revision.themeCode,
      difficulty: revision.difficulty,
      question: revision.questionText,
      choices: toInputJsonValue(revision.choices),
      answerIndex: revision.correctAnswerIndex,
      explanation: revision.explanation,
      wrongChoiceExplanation: toInputJsonValue(revision.wrongChoiceExplanations),
    }

    return {
      questionId: answer.questionId,
      questionRevisionId: revision.id,
      order: answer.order,
      selectedAnswerIndex: answer.selectedAnswerIndex,
      correctAnswerIndex: revision.correctAnswerIndex,
      isCorrect,
      answeredAt: answer.answeredAt,
      questionSnapshot: snapshot,
    }
  })

  let createdSession: QuizSessionWithAnswers

  try {
    createdSession = await prisma.quizSession.create({
      data: {
        id: input.sessionId,
        userId,
        mode: input.mode,
        themeFilter: input.config.theme,
        difficultyFilter: input.config.difficulty,
        questionCount: input.answers.length,
        correctCount: answerRows.filter((answer) => answer.isCorrect).length,
        startedAt: input.startedAt,
        completedAt: input.completedAt,
        answers: {
          create: answerRows,
        },
      },
      include: {
        answers: {
          orderBy: {
            order: 'asc',
          },
        },
      },
    })
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      throw error
    }

    // 同一セッションの並行再送なら、先に完了した保存結果を再利用します。
    const concurrentlySavedSession = await prisma.quizSession.findFirst({
      where: {
        id: input.sessionId,
        userId,
      },
      include: {
        answers: {
          orderBy: {
            order: 'asc',
          },
        },
      },
    })

    if (!concurrentlySavedSession) {
      throw error
    }

    return {
      statusCode: 200,
      history: mapQuizSessionToHistory(concurrentlySavedSession),
    }
  }

  return {
    statusCode: 201,
    history: mapQuizSessionToHistory(createdSession),
  }
}
