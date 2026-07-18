<script setup lang="ts">
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import QuizStartForm from '@/components/quiz/QuizStartForm.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'
import { ROUTES } from '@/router'
import { useQuizStore } from '@/stores/quizStore'
import type { QuizStartConfig } from '@/types/quiz'
import PageHeader from '@/components/common/PageHeader.vue'

const router = useRouter()
const quizStore = useQuizStore()

const handleStart = async (config: QuizStartConfig): Promise<void> => {
  const started = await quizStore.startQuiz(config)

  if (started) {
    await router.push(ROUTES.QUIZ)
  }
}
</script>

<template>
  <AppLayout>
    <!--
      PCではタイトルと回答数カードを横並びにし、
      画面幅が狭い場合は縦並びにします。
    -->
    <header class="mb-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      <PageHeader title="クイズ" description="学習テーマ・出題数・難易度を選んで開始します。" />
      <WeeklyAnswerCountCard :count="156" />
    </header>

    <p
      v-if="quizStore.errorMessage"
      class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 font-bold text-rose-700"
    >
      {{ quizStore.errorMessage }}
    </p>

    <QuizStartForm @start="handleStart" />
  </AppLayout>
</template>
