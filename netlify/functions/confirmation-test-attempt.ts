import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import {
  getConfirmationTestAttempt,
  startConfirmationTestAttempt,
} from './_shared/confirmationTestService'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed } from './_shared/http'
import { isUuid } from './_shared/validation'

const handler: Handler = async (event) => {
  try {
    const userId = await requireUserId(event)

    if (event.httpMethod === 'POST') {
      // userId・weekKeyはリクエストから受け取らず、認証情報とJST現在時刻だけで開始する。
      if (event.body) throw new FunctionError('INVALID_REQUEST')
      return json(200, await startConfirmationTestAttempt(userId))
    }
    if (event.httpMethod !== 'GET') return methodNotAllowed(['GET', 'POST'])

    const attemptId = event.queryStringParameters?.attemptId
    if (!isUuid(attemptId)) throw new FunctionError('INVALID_REQUEST')
    return json(200, await getConfirmationTestAttempt(userId, attemptId))
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
