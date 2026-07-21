<script setup lang="ts">
/* メールリンクで確立された回復セッションを使い、新しいパスワードを設定する画面。 */
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'
import { ROUTES } from '@/router'
import { useAuthStore } from '@/stores/authStore'

const router = useRouter()
const authStore = useAuthStore()

const password = ref('')
const passwordConfirmation = ref('')
// 入力検証エラーはSupabase由来のStoreエラーと分け、同じ表示領域で優先表示する。
const localErrorMessage = ref('')
const isUpdated = ref(false)

const handleSubmit = async (): Promise<void> => {
  localErrorMessage.value = ''

  if (!authStore.isAuthenticated) {
    // 有効な回復セッションがない直接アクセスや期限切れリンクでは更新APIを呼ばない。
    localErrorMessage.value =
      '再設定リンクが無効または期限切れです。再度メールを送信してください。'
    return
  }

  if (password.value.length < 8) {
    localErrorMessage.value =
      'パスワードは8文字以上で入力してください。'
    return
  }

  if (
    password.value
    !== passwordConfirmation.value
  ) {
    localErrorMessage.value =
      'パスワードが一致していません。'
    return
  }

  const updated =
    await authStore.updatePassword({
      password: password.value,
    })

  if (updated) {
    // 更新完了後はパスワード入力を隠し、クイズへの遷移だけを提示する。
    isUpdated.value = true
  }
}

const goToQuiz = async (): Promise<void> => {
  await router.replace(ROUTES.QUIZ_START)
}

onMounted(() => {
  authStore.clearError()
})
</script>

<template>
  <AuthCard
    title="新しいパスワードを設定"
    description="今後ログインに使用するパスワードを入力してください。"
  >
    <div v-if="isUpdated">
      <div
        class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm font-bold leading-6 text-emerald-800"
      >
        パスワードを更新しました。
      </div>

      <button
        type="button"
        class="mt-6 min-h-12 w-full rounded-xl bg-emerald-700 px-5 font-bold text-white transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
        @click="goToQuiz"
      >
        クイズへ移動する
      </button>
    </div>

    <form
      v-else
      class="space-y-5"
      @submit.prevent="handleSubmit"
    >
      <p
        v-if="
          localErrorMessage
          || authStore.errorMessage
        "
        role="alert"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold leading-6 text-rose-700"
      >
        {{
          localErrorMessage
          || authStore.errorMessage
        }}
      </p>

      <PasswordInput
        id="new-password"
        v-model="password"
        label="新しいパスワード"
        autocomplete="new-password"
      />

      <PasswordInput
        id="new-password-confirmation"
        v-model="passwordConfirmation"
        label="新しいパスワード（確認）"
        autocomplete="new-password"
      />

      <button
        type="submit"
        class="min-h-12 w-full rounded-xl bg-emerald-700 px-5 font-bold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="authStore.isLoading"
      >
        {{
          authStore.isLoading
            ? '更新中...'
            : 'パスワードを更新する'
        }}
      </button>
    </form>
  </AuthCard>
</template>
