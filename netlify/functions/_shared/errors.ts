import type { HandlerResponse } from '@netlify/functions'
import { Prisma } from '../../../generated/prisma/client'
import { FunctionError } from './functionError'
import { json } from './http'

export const handleFunctionError = (error: unknown): HandlerResponse => {
  if (error instanceof FunctionError) {
    switch (error.code) {
      case 'UNAUTHORIZED':
        return json(401, {
          message: 'ログインが必要です。',
        })
      case 'INVALID_REQUEST':
        return json(400, {
          message: 'リクエスト内容が不正です。',
        })
      case 'NOT_FOUND':
        return json(404, {
          message: '対象データが見つかりません。',
        })
      case 'QUESTION_NOT_FOUND':
        return json(400, {
          message: '対象の問題データが見つかりません。',
        })
    }
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return json(409, {
      message: '同じ識別子のデータが既に存在します。',
    })
  }

  const errorSummary =
    error instanceof Prisma.PrismaClientKnownRequestError
      ? { name: error.name, code: error.code }
      : error instanceof Error
        ? { name: error.name }
        : { type: typeof error }

  // 例外メッセージにはDB接続情報などが含まれる可能性があるため、分類情報だけを記録します。
  console.error('[Netlify Function] 予期しないエラー', errorSummary)

  return json(500, {
    message: 'サーバー処理中にエラーが発生しました。',
  })
}
