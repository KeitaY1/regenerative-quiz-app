<script setup lang="ts">
/* 登録後の確認メール送信先を表示し、ログイン画面への導線を提供する画面。 */
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import AuthCard from '@/components/auth/AuthCard.vue'
import { ROUTES } from '@/router/routes'

const route = useRoute()

// queryは配列も取り得るため、文字列の場合だけ表示へ利用する。
const email = computed(() => {
  return typeof route.query.email === 'string' ? route.query.email : ''
})
</script>

<template>
  <AuthCard
    title="確認メールを送信しました"
    description="メール内のリンクを開いて、メールアドレスの確認を完了してください。"
  >
    <div class="rounded-2xl border border-teal-200 bg-primary-light p-5">
      <div
        class="mx-auto flex size-12 items-center justify-center rounded-full bg-app-surface text-primary shadow-sm"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          class="size-6"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect width="20" height="16" x="2" y="4" rx="2" />
          <path d="m22 7-10 6L2 7" />
        </svg>
      </div>

      <p v-if="email" class="mt-4 break-all text-center text-sm font-black text-app-text">
        {{ email }}
      </p>

      <p class="mt-3 text-center text-sm font-medium leading-6 text-primary-hover">
        メールが見つからない場合は、迷惑メールフォルダも確認してください。
      </p>
    </div>

    <RouterLink
      :to="ROUTES.LOGIN"
      class="mt-6 flex min-h-12 w-full items-center justify-center rounded-xl border border-slate-300 bg-app-surface px-5 font-bold text-primary transition hover:border-slate-400 hover:bg-primary-light focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      ログイン画面へ戻る
    </RouterLink>
  </AuthCard>
</template>
