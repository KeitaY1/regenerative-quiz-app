/*
 * クイズに利用可能な現在版の問題カタログを返すNetlify Function。
 * 公開中かつ有効テーマに属するcurrent revisionだけをAPI用のQuestionへ変換する。
 */
import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { listPublishedQuestions } from './_shared/questionCatalogService'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    // 問題本文や正解を含むため、取得前にアクセストークンを検証する。
    await requireUserId(event)

    return json(200, await listPublishedQuestions())
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
