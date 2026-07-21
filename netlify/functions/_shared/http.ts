/* Netlify FunctionsのJSONレスポンス、JSONボディ解析、405応答を共通化する。 */
import type { HandlerEvent, HandlerResponse } from '@netlify/functions'
import { FunctionError } from './functionError'

// 認証ユーザーごとのデータを扱うため、共通レスポンスはブラウザやCDNへ保存させない。
export const json = (statusCode: number, body: unknown): HandlerResponse => {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
    body: JSON.stringify(body),
  }
}

/** リクエストボディをunknownとして解析し、構造検証は各APIのparserへ委ねる。 */
export const parseJsonBody = (event: HandlerEvent): unknown => {
  if (!event.body) {
    throw new FunctionError('INVALID_REQUEST')
  }

  try {
    const parsedBody: unknown = JSON.parse(event.body)

    return parsedBody
  } catch {
    throw new FunctionError('INVALID_REQUEST')
  }
}

// Allowヘッダーを付け、クライアントが利用可能なメソッドを判別できるようにする。
export const methodNotAllowed = (allowedMethods: string[]): HandlerResponse => {
  return {
    ...json(405, {
      message: '許可されていないHTTPメソッドです。',
    }),
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      allow: allowedMethods.join(', '),
    },
  }
}
