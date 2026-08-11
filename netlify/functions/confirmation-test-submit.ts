import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { submitConfirmationTestAttempt } from './_shared/confirmationTestService'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed, parseJsonBody } from './_shared/http'
import { isRecord, isUuid } from './_shared/validation'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'POST') return methodNotAllowed(['POST'])
    const userId = await requireUserId(event)
    const input = parseJsonBody(event)
    if (
      !isRecord(input) ||
      Object.keys(input).some((key) => key !== 'attemptId') ||
      !isUuid(input.attemptId)
    ) {
      throw new FunctionError('INVALID_REQUEST')
    }

    // 採点情報は受け取らず、固定snapshotとサーバー保存済み回答から原子的に算出する。
    return json(200, await submitConfirmationTestAttempt(userId, input.attemptId))
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
