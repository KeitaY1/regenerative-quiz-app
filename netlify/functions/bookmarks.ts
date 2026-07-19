import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed, parseJsonBody } from './_shared/http'
import { prisma } from './_shared/prisma'

const validateQuestionId = (questionId: unknown): number => {
  if (typeof questionId !== 'number' || !Number.isInteger(questionId) || questionId <= 0) {
    throw new Error('INVALID_REQUEST')
  }

  return questionId
}

const handler: Handler = async (event) => {
  try {
    const userId = await requireUserId(event)

    if (event.httpMethod === 'GET') {
      const bookmarks = await prisma.bookmark.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: 'desc',
        },
        select: {
          questionId: true,
          createdAt: true,
        },
      })

      return json(
        200,
        bookmarks.map((bookmark: { questionId: number; createdAt: Date }) => ({
          questionId: bookmark.questionId,
          createdAt: bookmark.createdAt.toISOString(),
        })),
      )
    }

    if (event.httpMethod === 'POST') {
      const body = parseJsonBody(event)

      if (typeof body !== 'object' || body === null) {
        throw new Error('INVALID_REQUEST')
      }

      const questionId = validateQuestionId(Reflect.get(body, 'questionId'))

      const question = await prisma.question.findFirst({
        where: {
          id: questionId,
          status: 'published',
        },
        select: {
          id: true,
        },
      })

      if (!question) {
        throw new Error(`QUESTION_NOT_FOUND:${questionId}`)
      }

      const bookmark = await prisma.bookmark.upsert({
        where: {
          userId_questionId: {
            userId,
            questionId,
          },
        },
        update: {},
        create: {
          userId,
          questionId,
        },
      })

      return json(201, {
        questionId: bookmark.questionId,
        createdAt: bookmark.createdAt.toISOString(),
      })
    }

    if (event.httpMethod === 'DELETE') {
      const rawQuestionId = event.queryStringParameters?.questionId

      // Number(undefined) が NaN になることに依存せず、必須パラメータを明示的に検証します。
      if (!rawQuestionId) {
        throw new Error('INVALID_REQUEST')
      }

      const questionId = validateQuestionId(Number(rawQuestionId))

      await prisma.bookmark.deleteMany({
        where: {
          userId,
          questionId,
        },
      })

      return {
        statusCode: 204,
      }
    }

    return methodNotAllowed(['GET', 'POST', 'DELETE'])
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
