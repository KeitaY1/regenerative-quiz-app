<script setup lang="ts">
/* 新規ユーザー入力を検証し、Supabaseの確認メール要否に応じて遷移先を分ける画面。 */
import { onMounted, ref } from 'vue'
import {
  RouterLink,
  useRouter,
} from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'
import { ROUTES } from '@/router'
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
    localErrorMessage.value =
      '表示名を入力してください。'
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
    <p
      v-if="
        localErrorMessage
        || authStore.errorMessage
      "
      role="alert"
      class="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold leading-6 text-rose-700"
    >
      {{
        localErrorMessage
        || authStore.errorMessage
      }}
    </p>

    <form
      class="space-y-5"
      @submit.prevent="handleSubmit"
    >
      <label for="signup-display-name" class="block">
        <span
          class="mb-2 block text-sm font-bold text-slate-800"
        >
          表示名
        </span>

        <input
          id="signup-display-name"
          v-model="displayName"
          type="text"
          autocomplete="name"
          required
          maxlength="50"
          class="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-950 outline-none transition placeholder:text-slate-400 hover:border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          placeholder="山田 太郎"
        />
      </label>

      <label for="signup-email" class="block">
        <span
          class="mb-2 block text-sm font-bold text-slate-800"
        >
          メールアドレス
        </span>

        <input
          id="signup-email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          class="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-950 outline-none transition placeholder:text-slate-400 hover:border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          placeholder="you@example.com"
        />
      </label>

      <PasswordInput
        id="signup-password"
        v-model="password"
        label="パスワード"
        autocomplete="new-password"
      />

      <p class="-mt-3 text-xs font-medium text-slate-500">
        8文字以上で入力してください。
      </p>

      <PasswordInput
        id="signup-password-confirmation"
        v-model="passwordConfirmation"
        label="パスワード（確認）"
        autocomplete="new-password"
      />

      <button
        type="submit"
        class="min-h-12 w-full rounded-xl bg-emerald-700 px-5 font-bold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="authStore.isLoading"
      >
        {{
          authStore.isLoading
            ? '登録中...'
            : 'アカウントを作成する'
        }}
      </button>
    </form>

    <template #footer>
      <p class="text-center text-sm text-slate-600">
        すでにアカウントをお持ちの方は
        <RouterLink
          :to="ROUTES.LOGIN"
          class="ml-1 font-bold text-emerald-700 hover:text-emerald-900 hover:underline"
        >
          ログイン
        </RouterLink>
      </p>
    </template>
  </AuthCard>
</template>
