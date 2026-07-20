import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed, parseJsonBody } from './_shared/http'
import { prisma } from './_shared/prisma'
import { isPositiveInt32, isRecord } from './_shared/validation'

const validateQuestionId = (questionId: unknown): number => {
  if (!isPositiveInt32(questionId)) {
    throw new FunctionError('INVALID_REQUEST')
  }

  return questionId
}

const parseQuestionIdQuery = (questionId: string | undefined): number => {
  if (!questionId || !/^[1-9]\d*$/.test(questionId)) {
    throw new FunctionError('INVALID_REQUEST')
  }

  return validateQuestionId(Number(questionId))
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
        bookmarks.map((bookmark) => ({
          questionId: bookmark.questionId,
          createdAt: bookmark.createdAt.toISOString(),
        })),
      )
    }

    if (event.httpMethod === 'POST') {
      const body = parseJsonBody(event)

      if (!isRecord(body)) {
        throw new FunctionError('INVALID_REQUEST')
      }

      const questionId = validateQuestionId(body.questionId)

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
        throw new FunctionError('QUESTION_NOT_FOUND')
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
      const questionId = parseQuestionIdQuery(event.queryStringParameters?.questionId)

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
