<script setup lang="ts">
/* メールリンクで確立された回復セッションを使い、新しいパスワードを設定する画面。 */
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppButton from '@/components/common/AppButton.vue'
import { ROUTES } from '@/router/routes'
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
    localErrorMessage.value = '再設定リンクが無効または期限切れです。再度メールを送信してください。'
    return
  }

  if (password.value.length < 8) {
    localErrorMessage.value = 'パスワードは8文字以上で入力してください。'
    return
  }

  if (password.value !== passwordConfirmation.value) {
    localErrorMessage.value = 'パスワードが一致していません。'
    return
  }

  const updated = await authStore.updatePassword({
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
      <AppAlert tone="success"> パスワードを更新しました。 </AppAlert>

      <AppButton type="button" class="mt-6" full-width @click="goToQuiz">
        クイズへ移動する
      </AppButton>
    </div>

    <form
      v-else
      class="space-y-5"
      :aria-busy="authStore.isLoading"
      :aria-describedby="
        localErrorMessage || authStore.errorMessage ? 'reset-password-form-error' : undefined
      "
      @submit.prevent="handleSubmit"
    >
      <AppAlert v-if="localErrorMessage || authStore.errorMessage" id="reset-password-form-error">
        {{ localErrorMessage || authStore.errorMessage }}
      </AppAlert>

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

      <AppButton type="submit" :disabled="authStore.isLoading" full-width>
        {{ authStore.isLoading ? '更新中...' : 'パスワードを更新する' }}
      </AppButton>
    </form>
  </AuthCard>
</template>
