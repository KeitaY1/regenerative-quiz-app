/*
 * Supabase Auth SDKの呼び出しをStoreから分離するService。
 * 画面状態は持たず、セッション取得・認証操作・状態変更購読だけを提供する。
 */
import type {
  AuthChangeEvent,
  Session,
} from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type {
  PasswordResetInput,
  SignInInput,
  SignUpInput,
  UpdatePasswordInput,
} from '@/types/auth'

export type AuthSubscription = {
  unsubscribe: () => void
}

// メール内リンクを、現在配信中のoriginにある画面へ戻す絶対URLへ変換する。
const getAppUrl = (path: string): string => {
  return new URL(path, window.location.origin).toString()
}

export const authService = {
  // ブラウザに永続化されたセッションを、アプリ起動時の認証状態へ復元する。
  async getSession(): Promise<Session | null> {
    const { data, error } = await supabase.auth.getSession()

    if (error) throw error

    return data.session
  },

  async signIn(input: SignInInput) {
    const { data, error } =
      await supabase.auth.signInWithPassword({
        email: input.email.trim(),
        password: input.password,
      })

    if (error) throw error

    return data
  },

  async signUp(input: SignUpInput) {
    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: {
        // 表示名はSupabase Authのユーザーメタデータへ保存し、確認後の表示にも再利用する。
        data: {
          display_name: input.displayName.trim(),
        },
        emailRedirectTo: getAppUrl('/login?confirmed=1'),
      },
    })

    if (error) throw error

    return data
  },

  async signOut(): Promise<void> {
    // このブラウザのセッションだけを終了し、他端末のログイン状態には影響させない。
    const { error } = await supabase.auth.signOut({
      scope: 'local',
    })

    if (error) throw error
  },

  async sendPasswordResetEmail(
    input: PasswordResetInput,
  ): Promise<void> {
    const { error } =
      await supabase.auth.resetPasswordForEmail(
        input.email.trim(),
        {
          // メールリンクで回復セッションを確立した後、パスワード更新画面へ戻す。
          redirectTo: getAppUrl('/reset-password'),
        },
      )

    if (error) throw error
  },

  async updatePassword(
    input: UpdatePasswordInput,
  ): Promise<void> {
    const { error } = await supabase.auth.updateUser({
      password: input.password,
    })

    if (error) throw error
  },

  subscribeAuthStateChange(
    callback: (
      event: AuthChangeEvent,
      session: Session | null,
    ) => void,
  ): AuthSubscription {
    // トークン更新やメールリンクからの復帰も、Storeへ同じ経路で通知する。
    const { data } =
      supabase.auth.onAuthStateChange(callback)

    return data.subscription
  },
}
