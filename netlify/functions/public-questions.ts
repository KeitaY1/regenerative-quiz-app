/*
 * ゲストクイズに必要な公開中問題だけを返すNetlify Function。
 * ユーザー別データを扱わず、公開条件と変換は認証付きAPIと同じServiceを利用する。
 */
import type { Handler } from '@netlify/functions'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { listPublishedQuestions } from './_shared/questionCatalogService'

const handler: Handler = async (event) => {
  const startedAt = performance.now()

  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    const dbStartedAt = performance.now()
    const questions = await listPublishedQuestions()

    return json(200, questions, {
      serverTiming: {
        startedAt,
        metrics: [
          {
            name: 'db',
            duration: performance.now() - dbStartedAt,
          },
        ],
      },
    })
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
