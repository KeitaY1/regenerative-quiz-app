/*
 * フロントエンドからNetlify Functionsを呼ぶ共通HTTPクライアント。
 * Supabaseセッションのトークン付与と、HTTPエラー・通信障害の分類を一か所で行う。
 */
import { supabase } from '@/lib/supabase'

const FUNCTION_BASE_PATH = '/.netlify/functions'

// HTTPレスポンスを受け取れた失敗。Storeはstatusを使って404や500を画面状態へ変換する。
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// fetch自体が完了しなかった失敗を、サーバーが返した4xx・5xxと区別する。
export class ApiNetworkError extends Error {
  constructor() {
    super('サーバーへ接続できませんでした。通信環境を確認してください。')
    this.name = 'ApiNetworkError'
  }
}

/** 現在のSupabaseセッションから、Functionが検証するアクセストークンを取り出す。 */
const getAccessToken = async (): Promise<string> => {
  const { data, error } = await supabase.auth.getSession()

  if (error) {
    throw error
  }

  const accessToken = data.session?.access_token

  if (!accessToken) {
    throw new Error('ログインが必要です。')
  }

  return accessToken
}

const requestFunction = async <T>(
  functionName: string,
  init: RequestInit,
  accessToken: string | null,
): Promise<T> => {
  const headers = new Headers(init.headers)

  if (accessToken) {
    // 呼び出し元が指定したヘッダーを維持しつつ、所有者判定に必要なBearerトークンを上書きする。
    headers.set('authorization', `Bearer ${accessToken}`)
  }

  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }

  let response: Response

  try {
    response = await fetch(`${FUNCTION_BASE_PATH}/${functionName}`, {
      ...init,
      headers,
    })
  } catch {
    // HTTPレスポンスを受け取れない通信障害は、4xx・5xxと分けて呼び出し元へ伝える。
    throw new ApiNetworkError()
  }

  // 204にはJSON本文がないため、response.json()を呼ばずに終了する。
  if (response.status === 204) {
    return undefined as T
  }

  // エラー本文がJSONでない場合も、ステータス分類を失わないようnullへフォールバックする。
  const responseBody = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      typeof responseBody?.message === 'string'
        ? responseBody.message
        : 'サーバーとの通信に失敗しました。'

    throw new ApiError(
      message,
      response.status,
      typeof responseBody?.code === 'string' ? responseBody.code : undefined,
      typeof responseBody?.details === 'object' && responseBody.details !== null
        ? (responseBody.details as Record<string, unknown>)
        : undefined,
    )
  }

  return responseBody as T
}

/**
 * 指定したNetlify Functionを認証付きで呼び出す。
 * 成功レスポンスは呼び出し元の型へ返し、失敗時はHTTPとネットワークで例外型を分ける。
 */
export const apiRequest = async <T>(functionName: string, init: RequestInit = {}): Promise<T> => {
  return requestFunction(functionName, init, await getAccessToken())
}

/** アカウントに属さない公開データ専用Functionを、認証ヘッダーなしで呼び出す。 */
export const publicApiRequest = async <T>(
  functionName: string,
  init: RequestInit = {},
): Promise<T> => {
  return requestFunction(functionName, init, null)
}
