<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppButton from '@/components/common/AppButton.vue'
import AnswerStatusList from '@/components/quiz/AnswerStatusList.vue'
import QuizResultSummary from '@/components/quiz/QuizResultSummary.vue'
import { ROUTES } from '@/router'
import { useHistoryStore } from '@/stores/historyStore'
import { useQuizStore } from '@/stores/quizStore'
import { useReviewStore } from '@/stores/reviewStore'

const router = useRouter()
const quizStore = useQuizStore()
const historyStore = useHistoryStore()
const reviewStore = useReviewStore()

const savedSessionId = ref<string | null>(null)

onMounted(() => {
  if (!quizStore.session || !quizStore.summary) {
    void router.replace(ROUTES.QUIZ_START)
    return
  }

  if (savedSessionId.value !== quizStore.session.id) {
    historyStore.addSessionHistory(
      quizStore.session,
      quizStore.summary,
    )

    reviewStore.applyAnswers(
      quizStore.session.answers,
      quizStore.session.questions,
    )

    savedSessionId.value = quizStore.session.id
  }
})

const missedQuestionIds = computed<number[]>(() => {
  return (
    quizStore.session?.answers
      .filter((answer) => !answer.isCorrect)
      .map((answer) => answer.questionId) ?? []
  )
})

const goToQuizStart = async (): Promise<void> => {
  quizStore.resetQuiz()
  await router.push(ROUTES.QUIZ_START)
}

const startMistakeReview = async (): Promise<void> => {
  const started = await quizStore.startReviewQuiz(
    missedQuestionIds.value,
    'mistake_review',
  )

  if (started) {
    await router.push(ROUTES.QUIZ)
  }
}
</script>

<template>
  <AppLayout>
    <template v-if="quizStore.summary">
      <h1
        class="mb-6 text-4xl font-black tracking-tight text-slate-900"
      >
        結果
      </h1>

      <QuizResultSummary
        :summary="quizStore.summary"
      />

      <div class="mt-6">
        <AnswerStatusList
          :answers="quizStore.summary.answers"
          :total="quizStore.summary.total"
        />
      </div>

      <div
        class="mt-8 flex flex-col-reverse gap-4 sm:flex-row sm:justify-end"
      >
        <AppButton
          variant="secondary"
          size="lg"
          @click="goToQuizStart"
        >
          クイズへ戻る
        </AppButton>

        <AppButton
          v-if="missedQuestionIds.length > 0"
          size="lg"
          @click="startMistakeReview"
        >
          間違えた問題を復習する
        </AppButton>
      </div>
    </template>
  </AppLayout>
</template>
