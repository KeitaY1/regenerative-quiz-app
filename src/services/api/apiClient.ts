import { supabase } from '@/lib/supabase'

const FUNCTION_BASE_PATH = '/.netlify/functions'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export class ApiNetworkError extends Error {
  constructor() {
    super('サーバーへ接続できませんでした。通信環境を確認してください。')
    this.name = 'ApiNetworkError'
  }
}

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

export const apiRequest = async <T>(
  functionName: string,
  init: RequestInit = {},
): Promise<T> => {
  const accessToken = await getAccessToken()

  const headers = new Headers(init.headers)

  headers.set('authorization', `Bearer ${accessToken}`)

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

  if (response.status === 204) {
    return undefined as T
  }

  const responseBody = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      typeof responseBody?.message === 'string'
        ? responseBody.message
        : 'サーバーとの通信に失敗しました。'

    throw new ApiError(message, response.status)
  }

  return responseBody as T
}
