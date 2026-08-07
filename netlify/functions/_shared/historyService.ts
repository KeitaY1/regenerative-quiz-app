/*
 * 学習履歴の検索・保存と、回答時点の問題revision解決を担当する。
 * セッションと回答スナップショットをPrismaで一体として保存し、再送時も二重登録しない。
 */
import { Prisma } from '../../../generated/prisma/client'
import { FunctionError } from './functionError'
import type { SaveHistoryInput } from './historyRequest'
import { mapQuizSessionToHistory, type QuizSessionWithAnswers } from './historyMapper'
import { prisma } from './prisma'

type RevisionForAnswer = {
  id: string
  questionId: number
  categoryCode: string
  questionType: string
  questionText: string
  choices: Prisma.JsonValue
  correctAnswerIndex: number
  explanation: string
  keyTerms: Prisma.JsonValue
  wrongChoiceExplanations: Prisma.JsonValue
  question: {
    sourceId: number
  }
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

/** 各回答で指定されたrevisionを問題IDごとに解決する。 */
const getRevisionsByQuestionId = async (
  input: SaveHistoryInput,
): Promise<Map<number, RevisionForAnswer>> => {
  const revisionIds = input.answers.map((answer) => answer.revisionId)

  // revisionIdがある回答は、回答時に表示した版をそのままスナップショット化する。
  const providedRevisions = await prisma.questionRevision.findMany({
    where: {
      id: {
        in: revisionIds,
      },
    },
    include: {
      question: {
        select: {
          sourceId: true,
        },
      },
    },
  })

  const revisionsById = new Map(providedRevisions.map((revision) => [revision.id, revision]))
  // キーは問題ID、値はその回答と一緒に保存するrevision。
  const revisionsByQuestionId = new Map<number, RevisionForAnswer>()

  for (const answer of input.answers) {
    const revision = revisionsById.get(answer.revisionId)

    // 別問題のrevision IDを指定した入力も、問題IDとの対応確認で拒否する。
    if (!revision || revision.questionId !== answer.questionId) {
      throw new FunctionError('QUESTION_NOT_FOUND')
    }

    revisionsByQuestionId.set(answer.questionId, revision)
  }

  return revisionsByQuestionId
}

/** 認証済みユーザーのセッションだけを、新しい完了日時順で回答とともに取得する。 */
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

/**
 * 回答履歴と問題スナップショットを保存する。
 * 同じユーザー・sessionIdの再送には既存履歴を返し、新規保存時だけ201を返す。
 */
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

  // 解決済みrevisionを基準に正誤とスナップショットを同時に組み立て、版の混在を防ぐ。
  const revisionsByQuestionId = await getRevisionsByQuestionId(input)
  const answerRows: Prisma.QuizAnswerCreateWithoutSessionInput[] = input.answers.map((answer) => {
    const revision = revisionsByQuestionId.get(answer.questionId)

    if (!revision) {
      throw new FunctionError('QUESTION_NOT_FOUND')
    }

    // 問題が後から改訂・非公開化されても、回答当時の表示を履歴詳細で再現できるよう保存する。
    const isCorrect = answer.selectedAnswerIndex === revision.correctAnswerIndex
    const snapshot: Prisma.InputJsonObject = {
      id: revision.questionId,
      sourceId: revision.question.sourceId,
      revisionId: revision.id,
      category: revision.categoryCode,
      questionType: revision.questionType,
      question: revision.questionText,
      choices: toInputJsonValue(revision.choices),
      answerIndex: revision.correctAnswerIndex,
      explanation: revision.explanation,
      keyTerms: toInputJsonValue(revision.keyTerms),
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
    // セッションと全回答をnested createし、途中までの履歴が残らないよう原子的に保存する。
    createdSession = await prisma.quizSession.create({
      data: {
        id: input.sessionId,
        userId,
        mode: input.mode,
        categoryFilter: input.config.category,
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
    // 初回作成であることを呼び出し元がHTTP 201として表現できるよう区別する。
    statusCode: 201,
    history: mapQuizSessionToHistory(createdSession),
  }
}
