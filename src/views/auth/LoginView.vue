<script setup lang="ts">
/* ログイン入力をAuth Storeへ渡し、成功後はRouterガードが保持した元URLへ戻す画面。 */
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppButton from '@/components/common/AppButton.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')

// メール確認リンクから戻った場合だけ、確認完了メッセージを表示する。
const isEmailConfirmed = computed(() => route.query.confirmed === '1')

/** 外部URLへの遷移を防ぎつつ、認証前に開いていたアプリ内URLを復元する。 */
const getSafeRedirectPath = (): string => {
  const redirect = route.query.redirect

  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')) {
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

  // 履歴詳細などの直リンクでは、ログイン画面を履歴へ残さず元URLへ戻る。
  await router.replace(getSafeRedirectPath())
}

onMounted(() => {
  // 前の認証操作で残ったエラーを、ログイン画面の初期表示へ混在させない。
  authStore.clearError()
})
</script>

<template>
  <AuthCard title="ログイン" description="登録したメールアドレスとパスワードを入力してください。">
    <AppAlert v-if="isEmailConfirmed" tone="success" class="mb-5">
      メールアドレスの確認が完了しました。ログインしてください。
    </AppAlert>

    <AppAlert v-if="authStore.errorMessage" id="login-form-error" class="mb-5">
      {{ authStore.errorMessage }}
    </AppAlert>

    <form
      class="space-y-5"
      :aria-busy="authStore.isLoading"
      :aria-describedby="authStore.errorMessage ? 'login-form-error' : undefined"
      @submit.prevent="handleSubmit"
    >
      <label for="login-email" class="block">
        <span class="mb-2 block text-sm font-bold text-slate-800"> メールアドレス </span>

        <input
          id="login-email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          class="app-input"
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
          class="text-sm font-bold text-primary hover:text-primary-hover hover:underline"
        >
          パスワードを忘れた方
        </RouterLink>
      </div>

      <AppButton type="submit" :disabled="authStore.isLoading" full-width>
        {{ authStore.isLoading ? 'ログイン中...' : 'ログイン' }}
      </AppButton>
    </form>

    <div class="mt-4 text-center">
      <RouterLink
        :to="ROUTES.QUIZ_START"
        replace
        class="inline-flex items-center justify-center text-sm font-bold text-primary hover:text-primary-hover hover:underline"
      >
        ログインせずにクイズを始める
      </RouterLink>
    </div>

    <template #footer>
      <p class="text-center text-sm text-slate-600">
        アカウントをお持ちでない方は
        <RouterLink
          :to="ROUTES.SIGN_UP"
          class="ml-1 font-bold text-primary hover:text-primary-hover hover:underline"
        >
          新規登録
        </RouterLink>
      </p>
    </template>
  </AuthCard>
</template>
