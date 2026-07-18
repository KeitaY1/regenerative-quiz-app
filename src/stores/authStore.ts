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
import type {
  PasswordResetInput,
  SignInInput,
  SignUpInput,
  SignUpResult,
  UpdatePasswordInput,
} from '@/types/auth'

let authSubscription: AuthSubscription | null = null
let initializePromise: Promise<void> | null = null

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
    const isInitialized = ref(false)
    const isLoading = ref(false)
    const errorMessage = ref('')

    const isAuthenticated = computed(
      () => session.value !== null,
    )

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

    const setSession = (
      nextSession: Session | null,
    ): void => {
      session.value = nextSession
      user.value = nextSession?.user ?? null
    }

    const clearError = (): void => {
      errorMessage.value = ''
    }

    const initialize = async (): Promise<void> => {
      if (isInitialized.value) return

      if (initializePromise) {
        await initializePromise
        return
      }

      initializePromise = (async () => {
        try {
          const currentSession =
            await authService.getSession()

          setSession(currentSession)

          if (!authSubscription) {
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
