<script setup lang="ts">
/* クイズ条件を受け取り、Quiz Storeでセッションを作成して回答画面へ遷移する開始画面。 */
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import QuizStartForm from '@/components/quiz/QuizStartForm.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'
import { ROUTES } from '@/router/routes'
import { QUESTION_CATEGORIES } from '@/constants/quiz'
import type { QuestionCategory } from '@/types/question'
import { useAuthStore } from '@/stores/authStore'
import { useQuizStore } from '@/stores/quizStore'
import type { QuizStartConfig } from '@/types/quiz'
import PageHeader from '@/components/common/PageHeader.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import { measureAsync } from '@/utils/performance'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const quizStore = useQuizStore()
const isStartingQuiz = ref(false)
const hasNoQuestions = computed(() => {
  return quizStore.areQuestionsLoaded && quizStore.allQuestions.length === 0
})
const initialCategory = computed<QuestionCategory | 'all'>(() => {
  const category = route.query.category
  return typeof category === 'string' && QUESTION_CATEGORIES.includes(category as QuestionCategory)
    ? (category as QuestionCategory)
    : 'all'
})

const handleStart = async (config: QuizStartConfig): Promise<void> => {
  if (isStartingQuiz.value) {
    return
  }

  isStartingQuiz.value = true

  try {
    await measureAsync('quiz-start.total', async () => {
      // 問題カタログの取得・条件一致件数の検証はStoreへ委ねる。
      const started = await quizStore.startQuiz(config)

      if (started) {
        await router.push(ROUTES.QUIZ)
      }
    })
  } finally {
    // 取得・選択・遷移のどこで失敗しても、開始操作を再実行できる状態へ戻す。
    isStartingQuiz.value = false
  }
}

onMounted(() => {
  // 条件を選んでいる時間に問題準備を進め、開始画面の初期描画自体は待たせない。
  void quizStore.prefetchQuestions()
})
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-5xl">
      <!--
        PCではタイトルと回答数カードを横並びにし、
        画面幅が狭い場合は縦並びにします。
      -->
      <header class="mb-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <PageHeader title="クイズ" description="学習カテゴリと出題数を選んで開始します。" />
        <WeeklyAnswerCountCard v-if="authStore.isAuthenticated" class="w-full sm:w-auto" />
      </header>

      <AppAlert v-if="quizStore.errorMessage" class="mb-4">
        {{ quizStore.errorMessage }}
      </AppAlert>

      <AppAlert v-else-if="hasNoQuestions" tone="info" class="mb-4">
        現在、このカテゴリの問題を準備中です。
      </AppAlert>

      <QuizStartForm
        :is-starting="isStartingQuiz"
        :is-disabled="hasNoQuestions"
        :initial-category="initialCategory"
        @start="handleStart"
      />
    </div>
  </AppLayout>
</template>
