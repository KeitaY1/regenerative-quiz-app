<script setup lang="ts">
/* 新規ユーザー入力を検証し、Supabaseの確認メール要否に応じて遷移先を分ける画面。 */
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppButton from '@/components/common/AppButton.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const router = useRouter()
const authStore = useAuthStore()

const displayName = ref('')
const email = ref('')
const password = ref('')
const passwordConfirmation = ref('')
// ブラウザ標準検証で表せない表示名・パスワード一致条件を画面内で保持する。
const localErrorMessage = ref('')

const handleSubmit = async (): Promise<void> => {
  localErrorMessage.value = ''

  if (!displayName.value.trim()) {
    localErrorMessage.value = '表示名を入力してください。'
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

  const result = await authStore.signUp({
    displayName: displayName.value,
    email: email.value,
    password: password.value,
  })

  if (!result) return

  if (result === 'signed-in') {
    // メール確認不要の設定ではセッションが即時発行されるため、そのまま保護画面へ進む。
    await router.replace(ROUTES.QUIZ_START)
    return
  }

  // 確認待ちの場合は、送信先メールを案内画面へ引き継ぐ。
  await router.push({
    path: ROUTES.VERIFY_EMAIL,
    query: {
      email: email.value.trim(),
    },
  })
}

onMounted(() => {
  authStore.clearError()
})
</script>

<template>
  <AuthCard
    title="新規登録"
    description="アカウントを作成すると、学習履歴を複数端末で引き継げます。"
  >
    <AppAlert
      v-if="localErrorMessage || authStore.errorMessage"
      id="signup-form-error"
      class="mb-5"
    >
      {{ localErrorMessage || authStore.errorMessage }}
    </AppAlert>

    <form
      class="space-y-5"
      :aria-busy="authStore.isLoading"
      :aria-describedby="
        localErrorMessage || authStore.errorMessage ? 'signup-form-error' : undefined
      "
      @submit.prevent="handleSubmit"
    >
      <label for="signup-display-name" class="block">
        <span class="mb-2 block text-sm font-bold text-slate-800"> 表示名 </span>

        <input
          id="signup-display-name"
          v-model="displayName"
          type="text"
          autocomplete="name"
          required
          maxlength="50"
          class="app-input"
          placeholder="山田 太郎"
        />
      </label>

      <label for="signup-email" class="block">
        <span class="mb-2 block text-sm font-bold text-slate-800"> メールアドレス </span>

        <input
          id="signup-email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          class="app-input"
          placeholder="you@example.com"
        />
      </label>

      <PasswordInput
        id="signup-password"
        v-model="password"
        label="パスワード"
        autocomplete="new-password"
        describedby="signup-password-help"
      />

      <p id="signup-password-help" class="-mt-3 text-xs font-medium text-slate-500">
        8文字以上で入力してください。
      </p>

      <PasswordInput
        id="signup-password-confirmation"
        v-model="passwordConfirmation"
        label="パスワード（確認）"
        autocomplete="new-password"
      />

      <AppButton type="submit" :disabled="authStore.isLoading" full-width>
        {{ authStore.isLoading ? '登録中...' : 'アカウントを作成する' }}
      </AppButton>
    </form>

    <template #footer>
      <p class="text-center text-sm text-slate-600">
        すでにアカウントをお持ちの方は
        <RouterLink
          :to="ROUTES.LOGIN"
          class="ml-1 font-bold text-primary hover:text-primary-hover hover:underline"
        >
          ログイン
        </RouterLink>
      </p>
    </template>
  </AuthCard>
</template>
