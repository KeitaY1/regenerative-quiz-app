<script setup lang="ts">
/* パスワード再設定メールを要求し、送信前後の表示状態を切り替える画面。 */
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppButton from '@/components/common/AppButton.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const authStore = useAuthStore()

const email = ref('')
// API成功後はフォームを再送できない完了表示へ切り替える。
const isSent = ref(false)

const handleSubmit = async (): Promise<void> => {
  const sent = await authStore.sendPasswordResetEmail({
    email: email.value,
  })

  if (sent) {
    isSent.value = true
  }
}

onMounted(() => {
  // 別の認証画面で発生したStoreエラーを、このフォームへ持ち越さない。
  authStore.clearError()
})
</script>

<template>
  <AuthCard
    title="パスワードを再設定"
    description="登録したメールアドレスへ、パスワード再設定用のリンクを送信します。"
  >
    <AppAlert v-if="isSent" tone="success">
      再設定メールを送信しました。メール内のリンクを開いて、新しいパスワードを設定してください。
    </AppAlert>

    <template v-else>
      <AppAlert v-if="authStore.errorMessage" id="forgot-password-form-error" class="mb-5">
        {{ authStore.errorMessage }}
      </AppAlert>

      <form
        :aria-busy="authStore.isLoading"
        :aria-describedby="authStore.errorMessage ? 'forgot-password-form-error' : undefined"
        @submit.prevent="handleSubmit"
      >
        <label for="reset-email" class="block">
          <span class="mb-2 block text-sm font-bold text-slate-800"> メールアドレス </span>

          <input
            id="reset-email"
            v-model="email"
            type="email"
            autocomplete="email"
            required
            class="app-input"
            placeholder="you@example.com"
          />
        </label>

        <AppButton type="submit" class="mt-6" :disabled="authStore.isLoading" full-width>
          {{ authStore.isLoading ? '送信中...' : '再設定メールを送信する' }}
        </AppButton>
      </form>
    </template>

    <template #footer>
      <p class="text-center">
        <RouterLink
          :to="ROUTES.LOGIN"
          class="text-sm font-bold text-primary hover:text-primary-hover hover:underline"
        >
          ログイン画面へ戻る
        </RouterLink>
      </p>
    </template>
  </AuthCard>
</template>
