/*
 * ブラウザ側のSupabase Authクライアントを生成する。
 * DB操作には使わず、セッション管理とNetlify Functionsへ渡すアクセストークン取得だけを担う。
 */
import { createClient } from '@supabase/supabase-js'

// 公開用キーはViteのクライアント環境変数から読み、未設定なら起動時に明示的に失敗させる。
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl) {
  throw new Error(
    'VITE_SUPABASE_URLが設定されていません。.env.localを確認してください。',
  )
}

if (!supabasePublishableKey) {
  throw new Error(
    'VITE_SUPABASE_PUBLISHABLE_KEYが設定されていません。.env.localを確認してください。',
  )
}

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey,
  {
    auth: {
      // リロード後もログイン状態を復元し、期限前のトークン更新と認証リダイレクトを処理する。
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
)
