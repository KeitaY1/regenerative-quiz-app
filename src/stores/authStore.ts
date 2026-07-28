/*
 * Supabase Authのセッションと、認証画面で共有するloading・error状態を管理するStore。
 * SDK呼び出しはauthServiceへ委譲し、Routerと各Viewへ安定した認証状態を公開する。
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  Session,
  User,
} from '@supabase/supabase-js'
import {
  authService,
  type AuthSubscription,
} from '@/services/auth/authService'
import { inProgressQuizRepository } from '@/services/quiz/inProgressQuizRepository'
import type {
  PasswordResetInput,
  SignInInput,
  SignUpInput,
  SignUpResult,
  UpdatePasswordInput,
} from '@/types/auth'

// Storeが複数コンポーネントから初期化されても、購読と初期セッション取得を一度だけ行う。
let authSubscription: AuthSubscription | null = null
let initializePromise: Promise<void> | null = null

// Supabaseの代表的な英語エラーを、認証画面で表示する日本語へ集約する。
const getErrorMessage = (error: unknown): string => {
  const message =
    error instanceof Error
      ? error.message
      : '認証処理中にエラーが発生しました。'

  if (message.includes('Invalid login credentials')) {
    return 'メールアドレスまたはパスワードが正しくありません。'
  }

  if (message.includes('Email not confirmed')) {
    return 'メールアドレスの確認が完了していません。確認メールを開いてください。'
  }

  if (message.includes('User already registered')) {
    return 'このメールアドレスはすでに登録されています。'
  }

  if (message.includes('Password should be')) {
    return 'パスワードの条件を満たしていません。8文字以上で入力してください。'
  }

  if (
    message.includes('rate limit')
    || message.includes('Rate limit')
  ) {
    return '短時間に多くの操作が行われました。しばらく待ってから再度お試しください。'
  }

  return message
}

export const useAuthStore = defineStore(
  'auth',
  () => {
    const session = ref<Session | null>(null)
    const user = ref<User | null>(null)
    // Routerガードがセッション復元完了を待つためのフラグ。
    const isInitialized = ref(false)
    const isLoading = ref(false)
    const errorMessage = ref('')

    const isAuthenticated = computed(
      () => session.value !== null,
    )

    // 表示名が未登録の既存ユーザーは、メールアドレスのローカル部で補完する。
    const displayName = computed(() => {
      const metadataName =
        user.value?.user_metadata?.display_name

      if (
        typeof metadataName === 'string'
        && metadataName.trim()
      ) {
        return metadataName.trim()
      }

      const email = user.value?.email

      return email
        ? email.split('@')[0]
        : 'ユーザー'
    })

    // SessionとUserを常に同じタイミングで更新し、片方だけ古い状態を残さない。
    const setSession = (
      nextSession: Session | null,
    ): void => {
      const previousUserId = user.value?.id ?? null
      const nextUserId = nextSession?.user.id ?? null

      if (previousUserId && previousUserId !== nextUserId) {
        // タブ内の進行状況を別ユーザーへ引き継がず、ログアウト時にも残さない。
        inProgressQuizRepository.remove()
      }

      session.value = nextSession
      user.value = nextSession?.user ?? null
    }

    const clearError = (): void => {
      errorMessage.value = ''
    }

    /** 永続セッションを復元し、以後のトークン更新・ログイン状態変更を購読する。 */
    const initialize = async (): Promise<void> => {
      if (isInitialized.value) return

      if (initializePromise) {
        // Routerと起動処理から同時に呼ばれた場合は、同じ初期化完了を待つ。
        await initializePromise
        return
      }

      initializePromise = (async () => {
        try {
          const currentSession =
            await authService.getSession()

          setSession(currentSession)

          if (!authSubscription) {
            // Supabase側でセッションが更新された場合も、Storeの参照を同期する。
            authSubscription =
              authService.subscribeAuthStateChange(
                (_event, nextSession) => {
                  setSession(nextSession)
                },
              )
          }
        } catch (error) {
          setSession(null)
          errorMessage.value =
            getErrorMessage(error)
        } finally {
          isInitialized.value = true
        }
      })()

      await initializePromise
    }

    // 認証操作はbooleanまたは結果unionを返し、View側では画面遷移だけを判断する。
    const signIn = async (
      input: SignInInput,
    ): Promise<boolean> => {
      clearError()
      isLoading.value = true

      try {
        const data =
          await authService.signIn(input)

        setSession(data.session)
        return true
      } catch (error) {
        errorMessage.value =
          getErrorMessage(error)
        return false
      } finally {
        isLoading.value = false
      }
    }

    const signUp = async (
      input: SignUpInput,
    ): Promise<SignUpResult | null> => {
      clearError()
      isLoading.value = true

      try {
        const data =
          await authService.signUp(input)

        setSession(data.session)

        return data.session
          ? 'signed-in'
          : 'email-confirmation-required'
      } catch (error) {
        errorMessage.value =
          getErrorMessage(error)
        return null
      } finally {
        isLoading.value = false
      }
    }

    const signOut = async (): Promise<boolean> => {
      clearError()
      isLoading.value = true

      try {
        await authService.signOut()
        setSession(null)
        return true
      } catch (error) {
        errorMessage.value =
          getErrorMessage(error)
        return false
      } finally {
        isLoading.value = false
      }
    }

    const sendPasswordResetEmail = async (
      input: PasswordResetInput,
    ): Promise<boolean> => {
      clearError()
      isLoading.value = true

      try {
        await authService.sendPasswordResetEmail(
          input,
        )
        return true
      } catch (error) {
        errorMessage.value =
          getErrorMessage(error)
        return false
      } finally {
        isLoading.value = false
      }
    }

    const updatePassword = async (
      input: UpdatePasswordInput,
    ): Promise<boolean> => {
      clearError()
      isLoading.value = true

      try {
        await authService.updatePassword(input)
        return true
      } catch (error) {
        errorMessage.value =
          getErrorMessage(error)
        return false
      } finally {
        isLoading.value = false
      }
    }

    return {
      session,
      user,
      isInitialized,
      isLoading,
      errorMessage,
      isAuthenticated,
      displayName,
      initialize,
      signIn,
      signUp,
      signOut,
      sendPasswordResetEmail,
      updatePassword,
      clearError,
    }
  },
)
