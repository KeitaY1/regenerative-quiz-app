import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { getConfirmationTestOverview } from './_shared/confirmationTestService'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') return methodNotAllowed(['GET'])
    const userId = await requireUserId(event)
    return json(200, await getConfirmationTestOverview(userId))
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
