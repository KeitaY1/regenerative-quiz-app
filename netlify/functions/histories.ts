import type { Handler } from '@netlify/functions'
import {
  Prisma,
  type DifficultyFilter,
  type QuizMode,
  type QuizThemeFilter,
} from '../../generated/prisma/client'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import {
  json,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http'
import {
  mapQuizSessionToHistory,
} from './_shared/historyMapper'
import { prisma } from './_shared/prisma'

type SaveHistoryRequest = {
  sessionId: string
  mode: QuizMode
  startedAt: string
  completedAt: string
  config: {
    theme: QuizThemeFilter
    difficulty: DifficultyFilter
    questionCount: number
  }
  answers: Array<{
    questionId: number
    revisionId?: string
    selectedAnswerIndex: number
    answeredAt: string
    order: number
  }>
}

type RevisionForAnswer = {
  id: string
  questionId: number
  themeCode: string
  difficulty:
    | 'beginner'
    | 'intermediate'
    | 'advanced'
  questionText: string
  choices: Prisma.JsonValue
  correctAnswerIndex: number
  explanation: string
  wrongChoiceExplanations:
    Prisma.JsonValue
}

const toDate = (
  value: string,
): Date => {
  const date = new Date(value)

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    throw new Error(
      'INVALID_REQUEST',
    )
  }

  return date
}

const toInputJsonValue = (
  value: unknown,
): Prisma.InputJsonValue => {
  return JSON.parse(
    JSON.stringify(value),
  ) as Prisma.InputJsonValue
}

const validateRequest = (
  body: SaveHistoryRequest,
): void => {
  if (
    !body.sessionId
    || !body.startedAt
    || !body.completedAt
    || !body.config
    || !Array.isArray(
      body.answers,
    )
    || body.answers.length === 0
  ) {
    throw new Error(
      'INVALID_REQUEST',
    )
  }

  if (
    !Number.isInteger(
      body.config.questionCount,
    )
    || body.config.questionCount
      <= 0
  ) {
    throw new Error(
      'INVALID_REQUEST',
    )
  }

  if (
    body.answers.length
    !== body.config
      .questionCount
  ) {
    throw new Error(
      'INVALID_REQUEST',
    )
  }

  const questionIds =
    body.answers.map(
      (answer) =>
        answer.questionId,
    )

  if (
    new Set(questionIds).size
    !== questionIds.length
  ) {
    throw new Error(
      'INVALID_REQUEST',
    )
  }

  const orders =
    body.answers.map(
      (answer) =>
        answer.order,
    )

  if (
    new Set(orders).size
    !== orders.length
  ) {
    throw new Error(
      'INVALID_REQUEST',
    )
  }

  body.answers.forEach(
    (answer) => {
      if (
        !Number.isInteger(
          answer.questionId,
        )
        || answer.questionId
          <= 0
        || !Number.isInteger(
          answer
            .selectedAnswerIndex,
        )
        || answer
            .selectedAnswerIndex
          < 0
        || answer
            .selectedAnswerIndex
          > 3
        || !Number.isInteger(
          answer.order,
        )
        || answer.order < 1
        || !answer.answeredAt
      ) {
        throw new Error(
          'INVALID_REQUEST',
        )
      }

      toDate(
        answer.answeredAt,
      )
    },
  )

  toDate(body.startedAt)
  toDate(body.completedAt)
}

const getRevisions =
  async (
    body: SaveHistoryRequest,
  ): Promise<
    Map<
      number,
      RevisionForAnswer
    >
  > => {
    const revisionIds =
      body.answers.flatMap(
        (answer) =>
          answer.revisionId
            ? [
                answer
                  .revisionId,
              ]
            : [],
      )

    const providedRevisions =
      revisionIds.length > 0
        ? await prisma
            .questionRevision
            .findMany({
              where: {
                id: {
                  in:
                    revisionIds,
                },
              },
            })
        : []

    const providedById =
      new Map(
        providedRevisions.map(
          (revision) => [
            revision.id,
            revision,
          ],
        ),
      )

    const questionIdsWithoutRevision =
      body.answers
        .filter(
          (answer) =>
            !answer.revisionId,
        )
        .map(
          (answer) =>
            answer.questionId,
        )

    const currentQuestions =
      questionIdsWithoutRevision
        .length > 0
        ? await prisma.question
            .findMany({
              where: {
                id: {
                  in:
                    questionIdsWithoutRevision,
                },
                status:
                  'published',
              },
              include: {
                currentRevision:
                  true,
              },
            })
        : []

    const currentByQuestionId =
      new Map(
        currentQuestions.map(
          (question) => [
            question.id,
            question
              .currentRevision,
          ],
        ),
      )

    const result =
      new Map<
        number,
        RevisionForAnswer
      >()

    for (
      const answer
      of body.answers
    ) {
      const revision =
        answer.revisionId
          ? providedById.get(
              answer
                .revisionId,
            )
          : currentByQuestionId.get(
              answer
                .questionId,
            )

      if (
        !revision
        || revision.questionId
          !== answer.questionId
      ) {
        throw new Error(
          `QUESTION_NOT_FOUND:${answer.questionId}`,
        )
      }

      result.set(
        answer.questionId,
        revision,
      )
    }

    return result
  }

const handler: Handler =
  async (event) => {
    try {
      const userId =
        await requireUserId(
          event,
        )

      if (
        event.httpMethod
        === 'GET'
      ) {
        const sessions =
          await prisma
            .quizSession
            .findMany({
              where: {
                userId,
              },
              orderBy: {
                completedAt:
                  'desc',
              },
              include: {
                answers: {
                  orderBy: {
                    order:
                      'asc',
                  },
                },
              },
            })

        return json(
          200,
          sessions.map(
            mapQuizSessionToHistory,
          ),
        )
      }

      if (
        event.httpMethod
        === 'POST'
      ) {
        const body =
          parseJsonBody<
            SaveHistoryRequest
          >(event)

        validateRequest(body)

        /*
         * 同じsessionIdで再送された場合に、
         * 回答データを重複登録しないようにします。
         */
        const existing =
          await prisma
            .quizSession
            .findFirst({
              where: {
                id:
                  body.sessionId,
                userId,
              },
              include: {
                answers: {
                  orderBy: {
                    order:
                      'asc',
                  },
                },
              },
            })

        if (existing) {
          return json(
            200,
            mapQuizSessionToHistory(
              existing,
            ),
          )
        }

        const revisions =
          await getRevisions(
            body,
          )

        const answerRows:
          Prisma.QuizAnswerCreateWithoutSessionInput[] =
          body.answers.map(
            (answer) => {
              const revision =
                revisions.get(
                  answer
                    .questionId,
                )

              if (!revision) {
                throw new Error(
                  `QUESTION_NOT_FOUND:${answer.questionId}`,
                )
              }

              const isCorrect =
                answer
                  .selectedAnswerIndex
                === revision
                  .correctAnswerIndex

              const snapshot = {
                id:
                  revision
                    .questionId,
                revisionId:
                  revision.id,
                theme:
                  revision
                    .themeCode,
                difficulty:
                  revision
                    .difficulty,
                question:
                  revision
                    .questionText,
                choices:
                  revision
                    .choices,
                answerIndex:
                  revision
                    .correctAnswerIndex,
                explanation:
                  revision
                    .explanation,
                wrongChoiceExplanation:
                  revision
                    .wrongChoiceExplanations,
              }

              return {
                questionId:
                  answer
                    .questionId,
                questionRevisionId:
                  revision.id,
                order:
                  answer.order,
                selectedAnswerIndex:
                  answer
                    .selectedAnswerIndex,
                correctAnswerIndex:
                  revision
                    .correctAnswerIndex,
                isCorrect,
                answeredAt:
                  toDate(
                    answer
                      .answeredAt,
                  ),
                questionSnapshot:
                  toInputJsonValue(
                    snapshot,
                  ),
              }
            },
          )

        const correctCount =
          answerRows.filter(
            (answer) =>
              answer.isCorrect,
          ).length

        const saved =
          await prisma
            .quizSession
            .create({
              data: {
                id:
                  body.sessionId,
                userId,
                mode:
                  body.mode,
                themeFilter:
                  body.config
                    .theme,
                difficultyFilter:
                  body.config
                    .difficulty,
                questionCount:
                  body.answers
                    .length,
                correctCount,
                startedAt:
                  toDate(
                    body.startedAt,
                  ),
                completedAt:
                  toDate(
                    body.completedAt,
                  ),
                answers: {
                  create:
                    answerRows,
                },
              },
              include: {
                answers: {
                  orderBy: {
                    order:
                      'asc',
                  },
                },
              },
            })

        return json(
          201,
          mapQuizSessionToHistory(
            saved,
          ),
        )
      }

      return methodNotAllowed([
        'GET',
        'POST',
      ])
    } catch (error) {
      return handleFunctionError(
        error,
      )
    }
  }

export { handler }
