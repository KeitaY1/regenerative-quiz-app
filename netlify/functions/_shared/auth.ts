/*
 * 各Netlify Functionで共通利用する認証処理。
 * AuthorizationヘッダーのアクセストークンをSupabase Authで検証し、DB検索に使うユーザーIDを返す。
 */
import type { HandlerEvent } from '@netlify/functions'
import { createClient } from '@supabase/supabase-js'
import { FunctionError } from './functionError'

// Netlify用の環境変数を優先しつつ、既存のローカル開発環境で使うVite名も受け付ける。
const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL

const supabasePublishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error('SUPABASE_URLまたはSUPABASE_PUBLISHABLE_KEYが設定されていません。')
}

// Functionはリクエストごとにトークンを検証するため、ブラウザ向けのセッション永続化は行わない。
const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})

/**
 * BearerトークンをSupabase Authで検証し、認証済みユーザーのIDを返す。
 * クライアントが送る任意のユーザーIDをDBの所有者判定に使わないための共通入口となる。
 */
export const requireUserId = async (event: HandlerEvent): Promise<string> => {
  const authorization = event.headers.authorization ?? event.headers.Authorization

  if (!authorization) {
    throw new FunctionError('UNAUTHORIZED')
  }

  // 値の追加された不正なAuthorizationヘッダーも受理しない。
  const [scheme, accessToken, extraValue] = authorization.trim().split(/\s+/)

  if (scheme?.toLowerCase() !== 'bearer' || !accessToken || extraValue) {
    throw new FunctionError('UNAUTHORIZED')
  }

  // JWTの形式確認だけではなく、Supabaseへ問い合わせて現在も有効なユーザーか確認する。
  const { data, error } = await supabase.auth.getUser(accessToken)

  if (error || !data.user) {
    throw new FunctionError('UNAUTHORIZED')
  }

  return data.user.id
}
