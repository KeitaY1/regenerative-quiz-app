/*
 * ゲストのIndexedDB更新判定に必要な、公開問題カタログのversionを返す。
 * 認証ユーザー用APIは従来どおり認証必須のまま維持する。
 */
import type { Handler } from '@netlify/functions'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { getQuestionCatalog } from './_shared/questionCatalogService'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    return json(200, await getQuestionCatalog())
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
