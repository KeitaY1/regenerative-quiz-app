/*
 * 問題カタログのversionと更新日時を返すNetlify Function。
 * クライアントはこの値をIndexedDB内の問題データを更新するかの判定に使う。
 */
import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { getQuestionCatalog } from './_shared/questionCatalogService'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    // 問題データと同様、カタログ情報も認証済みユーザーだけに公開する。
    await requireUserId(event)

    return json(200, await getQuestionCatalog())
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
