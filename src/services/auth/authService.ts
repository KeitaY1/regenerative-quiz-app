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

const getAppUrl = (path: string): string => {
  return new URL(path, window.location.origin).toString()
}

export const authService = {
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
    const { data } =
      supabase.auth.onAuthStateChange(callback)

    return data.subscription
  },
}
