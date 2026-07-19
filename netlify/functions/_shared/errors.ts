import type { HandlerResponse } from '@netlify/functions'
import { json } from './http'

export const handleFunctionError = (error: unknown): HandlerResponse => {
  const message = error instanceof Error ? error.message : 'UNKNOWN_ERROR'

  if (message === 'UNAUTHORIZED') {
    return json(401, {
      message: 'ログインが必要です。',
    })
  }

  if (message === 'INVALID_REQUEST') {
    return json(400, {
      message: 'リクエスト内容が不正です。',
    })
  }

  if (message === 'NOT_FOUND') {
    return json(404, {
      message: '対象データが見つかりません。',
    })
  }

  if (message.startsWith('QUESTION_NOT_FOUND:')) {
    return json(400, {
      message: '対象の問題データが見つかりません。',
    })
  }

  console.error(error)

  return json(500, {
    message: 'サーバー処理中にエラーが発生しました。',
  })
}
