import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { saveConfirmationTestAnswer } from './_shared/confirmationTestService'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed, parseJsonBody } from './_shared/http'
import { isRecord, isUuid } from './_shared/validation'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'PUT') return methodNotAllowed(['PUT'])
    const userId = await requireUserId(event)
    const input = parseJsonBody(event)

    if (
      !isRecord(input) ||
      Object.keys(input).some(
        (key) => !['attemptId', 'confirmationTestQuestionId', 'selectedAnswerIndex'].includes(key),
      ) ||
      !isUuid(input.attemptId) ||
      !isUuid(input.confirmationTestQuestionId) ||
      typeof input.selectedAnswerIndex !== 'number' ||
      !Number.isSafeInteger(input.selectedAnswerIndex)
    ) {
      throw new FunctionError('INVALID_REQUEST')
    }

    return json(
      200,
      await saveConfirmationTestAnswer({
        userId,
        attemptId: input.attemptId,
        confirmationTestQuestionId: input.confirmationTestQuestionId,
        selectedAnswerIndex: input.selectedAnswerIndex,
      }),
    )
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
