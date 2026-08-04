/*
 * 学習履歴の一覧取得と新規保存を受け付けるNetlify Function。
 * 認証・HTTP入力の検証後、履歴固有の検索・保存処理を共有Serviceへ委譲する。
 */
import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { parseSaveHistoryRequest } from './_shared/historyRequest'
import { listQuizHistories, saveQuizHistory } from './_shared/historyService'
import { json, methodNotAllowed, parseJsonBody } from './_shared/http'

const handler: Handler = async (event) => {
  const startedAt = performance.now()

  try {
    // 保存先・取得対象のユーザーは、検証済みトークンだけから特定する。
    const userId = await requireUserId(event)

    if (event.httpMethod === 'GET') {
      // Service側の検索条件にuserIdを渡し、他ユーザーのセッションを一覧へ混在させない。
      return json(200, await listQuizHistories(userId))
    }

    if (event.httpMethod !== 'POST') {
      return methodNotAllowed(['GET', 'POST'])
    }

    // unknownのJSONを検証・正規化してから、revision解決とスナップショット保存へ進む。
    const input = parseSaveHistoryRequest(parseJsonBody(event))
    const dbStartedAt = performance.now()
    const savedHistory = await saveQuizHistory(userId, input)

    return json(savedHistory.statusCode, savedHistory.history, {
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
