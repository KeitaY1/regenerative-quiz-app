<script setup lang="ts">
/* パスワード再設定メールを要求し、送信前後の表示状態を切り替える画面。 */
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import { ROUTES } from '@/router'
import { useAuthStore } from '@/stores/authStore'

const authStore = useAuthStore()

const email = ref('')
// API成功後はフォームを再送できない完了表示へ切り替える。
const isSent = ref(false)

const handleSubmit = async (): Promise<void> => {
  const sent =
    await authStore.sendPasswordResetEmail({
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
    <div
      v-if="isSent"
      class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm font-bold leading-6 text-emerald-800"
    >
      再設定メールを送信しました。メール内のリンクを開いて、新しいパスワードを設定してください。
    </div>

    <template v-else>
      <p
        v-if="authStore.errorMessage"
        role="alert"
        class="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold leading-6 text-rose-700"
      >
        {{ authStore.errorMessage }}
      </p>

      <form @submit.prevent="handleSubmit">
        <label for="reset-email" class="block">
          <span
            class="mb-2 block text-sm font-bold text-slate-800"
          >
            メールアドレス
          </span>

          <input
            id="reset-email"
            v-model="email"
            type="email"
            autocomplete="email"
            required
            class="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-950 outline-none transition placeholder:text-slate-400 hover:border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
            placeholder="you@example.com"
          />
        </label>

        <button
          type="submit"
          class="mt-6 min-h-12 w-full rounded-xl bg-emerald-700 px-5 font-bold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          :disabled="authStore.isLoading"
        >
          {{
            authStore.isLoading
              ? '送信中...'
              : '再設定メールを送信する'
          }}
        </button>
      </form>
    </template>

    <template #footer>
      <p class="text-center">
        <RouterLink
          :to="ROUTES.LOGIN"
          class="text-sm font-bold text-emerald-700 hover:text-emerald-900 hover:underline"
        >
          ログイン画面へ戻る
        </RouterLink>
      </p>
    </template>
  </AuthCard>
</template>
