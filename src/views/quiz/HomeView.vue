<script setup lang="ts">
/* クイズ条件を受け取り、Quiz Storeでセッションを作成して回答画面へ遷移する開始画面。 */
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import QuizStartForm from '@/components/quiz/QuizStartForm.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'
import { useQuizStore } from '@/stores/quizStore'
import type { QuizStartConfig } from '@/types/quiz'
import PageHeader from '@/components/common/PageHeader.vue'
import AppAlert from '@/components/common/AppAlert.vue'

const router = useRouter()
const authStore = useAuthStore()
const quizStore = useQuizStore()

const handleStart = async (config: QuizStartConfig): Promise<void> => {
  // 問題カタログの取得・条件一致件数の検証はStoreへ委ねる。
  const started = await quizStore.startQuiz(config)

  if (started) {
    await router.push(ROUTES.QUIZ)
  }
}
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-5xl">
      <!--
        PCではタイトルと回答数カードを横並びにし、
        画面幅が狭い場合は縦並びにします。
      -->
      <header class="mb-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <PageHeader title="クイズ" description="学習テーマ・出題数・難易度を選んで開始します。" />
        <WeeklyAnswerCountCard v-if="authStore.isAuthenticated" class="w-full sm:w-auto" />
      </header>

      <AppAlert v-if="quizStore.errorMessage" class="mb-4">
        {{ quizStore.errorMessage }}
      </AppAlert>

      <QuizStartForm @start="handleStart" />
    </div>
  </AppLayout>
</template>
