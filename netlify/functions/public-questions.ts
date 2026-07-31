/*
 * ゲストクイズに必要な公開中問題だけを返すNetlify Function。
 * ユーザー別データを扱わず、公開条件と変換は認証付きAPIと同じServiceを利用する。
 */
import type { Handler } from '@netlify/functions'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { listPublishedQuestions } from './_shared/questionCatalogService'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    return json(200, await listPublishedQuestions())
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
