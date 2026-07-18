<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  RouterLink,
  useRoute,
  useRouter,
} from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'
import { ROUTES } from '@/router'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')

const isEmailConfirmed = computed(
  () => route.query.confirmed === '1',
)

const getSafeRedirectPath = (): string => {
  const redirect = route.query.redirect

  if (
    typeof redirect === 'string'
    && redirect.startsWith('/')
    && !redirect.startsWith('//')
  ) {
    return redirect
  }

  return ROUTES.QUIZ_START
}

const handleSubmit = async (): Promise<void> => {
  const signedIn = await authStore.signIn({
    email: email.value,
    password: password.value,
  })

  if (!signedIn) return

  await router.replace(getSafeRedirectPath())
}

onMounted(() => {
  authStore.clearError()
})
</script>

<template>
  <AuthCard
    title="ログイン"
    description="登録したメールアドレスとパスワードを入力してください。"
  >
    <p
      v-if="isEmailConfirmed"
      class="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800"
    >
      メールアドレスの確認が完了しました。ログインしてください。
    </p>

    <p
      v-if="authStore.errorMessage"
      role="alert"
      class="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold leading-6 text-rose-700"
    >
      {{ authStore.errorMessage }}
    </p>

    <form
      class="space-y-5"
      @submit.prevent="handleSubmit"
    >
      <label for="login-email" class="block">
        <span
          class="mb-2 block text-sm font-bold text-slate-800"
        >
          メールアドレス
        </span>

        <input
          id="login-email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          class="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-950 outline-none transition placeholder:text-slate-400 hover:border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          placeholder="you@example.com"
        />
      </label>

      <PasswordInput
        id="login-password"
        v-model="password"
        label="パスワード"
        autocomplete="current-password"
      />

      <div class="text-right">
        <RouterLink
          :to="ROUTES.FORGOT_PASSWORD"
          class="text-sm font-bold text-emerald-700 hover:text-emerald-900 hover:underline"
        >
          パスワードを忘れた方
        </RouterLink>
      </div>

      <button
        type="submit"
        class="min-h-12 w-full rounded-xl bg-emerald-700 px-5 font-bold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="authStore.isLoading"
      >
        {{
          authStore.isLoading
            ? 'ログイン中...'
            : 'ログイン'
        }}
      </button>
    </form>

    <template #footer>
      <p class="text-center text-sm text-slate-600">
        アカウントをお持ちでない方は
        <RouterLink
          :to="ROUTES.SIGN_UP"
          class="ml-1 font-bold text-emerald-700 hover:text-emerald-900 hover:underline"
        >
          新規登録
        </RouterLink>
      </p>
    </template>
  </AuthCard>
</template>
