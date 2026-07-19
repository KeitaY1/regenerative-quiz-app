import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { prisma } from './_shared/prisma'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    await requireUserId(event)

    const catalog = await prisma.questionCatalogMeta.findUnique({
      where: {
        id: 1,
      },
    })

    return json(200, {
      version: catalog?.version.toString() ?? '0',
      updatedAt: catalog?.updatedAt.toISOString() ?? null,
    })
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
