import { supabase } from '@/lib/supabase'

const FUNCTION_BASE_PATH = '/.netlify/functions'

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

  const response = await fetch(`${FUNCTION_BASE_PATH}/${functionName}`, {
    ...init,
    headers,
  })

  if (response.status === 204) {
    return undefined as T
  }

  const responseBody = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      typeof responseBody?.message === 'string'
        ? responseBody.message
        : 'サーバーとの通信に失敗しました。'

    throw new Error(message)
  }

  return responseBody as T
}
