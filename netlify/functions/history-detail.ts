import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { mapQuizSessionToHistory } from './_shared/historyMapper'
import { prisma } from './_shared/prisma'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    const userId = await requireUserId(event)

    const historyId = event.queryStringParameters?.historyId

    if (!historyId) {
      throw new Error('INVALID_REQUEST')
    }

    const session = await prisma.quizSession.findFirst({
      where: {
        id: historyId,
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

    if (!session) {
      throw new Error('NOT_FOUND')
    }

    return json(200, mapQuizSessionToHistory(session))
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
