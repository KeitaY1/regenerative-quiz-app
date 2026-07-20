import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { parseSaveHistoryRequest } from './_shared/historyRequest'
import { listQuizHistories, saveQuizHistory } from './_shared/historyService'
import { json, methodNotAllowed, parseJsonBody } from './_shared/http'

const handler: Handler = async (event) => {
  try {
    const userId = await requireUserId(event)

    if (event.httpMethod === 'GET') {
      return json(200, await listQuizHistories(userId))
    }

    if (event.httpMethod !== 'POST') {
      return methodNotAllowed(['GET', 'POST'])
    }

    const input = parseSaveHistoryRequest(parseJsonBody(event))
    const savedHistory = await saveQuizHistory(userId, input)

    return json(savedHistory.statusCode, savedHistory.history)
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
