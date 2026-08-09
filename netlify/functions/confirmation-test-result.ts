import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { getConfirmationTestResult } from './_shared/confirmationTestService'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed } from './_shared/http'
import { isUuid } from './_shared/validation'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') return methodNotAllowed(['GET'])
    const userId = await requireUserId(event)
    const attemptId = event.queryStringParameters?.attemptId
    if (!isUuid(attemptId)) throw new FunctionError('INVALID_REQUEST')
    return json(200, await getConfirmationTestResult(userId, attemptId))
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
