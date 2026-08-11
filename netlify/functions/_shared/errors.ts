/*
 * Function内の例外を、共通のHTTPステータスと公開可能なメッセージへ変換する。
 * 予期しない例外の詳細はレスポンスへ含めず、サーバーログにも分類情報だけを残す。
 */
import type { HandlerResponse } from '@netlify/functions'
import { Prisma } from '../../../generated/prisma/client'
import { FunctionError } from './functionError'
import { json } from './http'

/** 業務上想定されるエラーと未知の例外を、安全なHTTPレスポンスへ変換する。 */
export const handleFunctionError = (error: unknown): HandlerResponse => {
  // 入力・認証・存在確認の失敗は、呼び出し元が対処できるステータスへ分ける。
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
          code: error.code,
          message: '対象の問題データが見つかりません。',
        })
      case 'ALREADY_SUBMITTED':
        return json(409, {
          code: error.code,
          message: 'この確認テストは提出済みです。',
        })
      case 'WEEK_EXPIRED':
        return json(409, {
          code: error.code,
          message: 'この確認テストの受験期間は終了しました。',
        })
      case 'INCOMPLETE':
        return json(409, {
          code: error.code,
          message: '未回答の問題があります。すべて回答してから提出してください。',
          details: error.details,
        })
      case 'CONFIRMATION_TEST_UNAVAILABLE':
        return json(503, {
          code: error.code,
          message: '今週の確認テストを準備できませんでした。しばらくしてから再試行してください。',
        })
    }
  }

  // 共通層まで到達した一意制約違反は、API上の競合として409へ変換する。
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

  // Prismaのメッセージやスタックトレースをクライアントへ公開しない。
  return json(500, {
    message: 'サーバー処理中にエラーが発生しました。',
  })
}
