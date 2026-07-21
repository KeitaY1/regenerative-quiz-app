<script setup lang="ts">
/* 完了セッションの集計を表示し、履歴APIへの保存と間違い問題の再出題を行う結果画面。 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppButton from '@/components/common/AppButton.vue'
import AnswerStatusList from '@/components/quiz/AnswerStatusList.vue'
import QuizResultSummary from '@/components/quiz/QuizResultSummary.vue'
import { ROUTES } from '@/router'
import { useHistoryStore } from '@/stores/historyStore'
import { useQuizStore } from '@/stores/quizStore'

const router = useRouter()
const quizStore = useQuizStore()
const historyStore = useHistoryStore()

// 同じコンポーネント内でonMounted相当の保存処理が重なっても、同一セッションを再送しない。
const savedSessionId = ref<string | null>(null)

const isSaving = ref(false)

const saveErrorMessage = ref('')

onMounted(async () => {
  // 未完了セッションの直リンクでは、履歴へ不完全な回答を保存しない。
  if (!quizStore.session || !quizStore.summary) {
    await router.replace(ROUTES.QUIZ_START)

    return
  }

  if (savedSessionId.value === quizStore.session.id) {
    return
  }

  isSaving.value = true
  saveErrorMessage.value = ''

  try {
    // Storeへ楽観反映した後、Netlify Functionで回答スナップショットを永続化する。
    await historyStore.addSessionHistory(quizStore.session, quizStore.summary)

    savedSessionId.value = quizStore.session.id
  } catch (error) {
    console.error('[ResultView] 学習結果を保存できませんでした。', error)

    saveErrorMessage.value =
      error instanceof Error
        ? error.message
        : '学習結果を保存できませんでした。'
  } finally {
    isSaving.value = false
  }
})

// 現在のセッションで不正解だった問題IDだけを、復習クイズの入力にする。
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
      <h1 class="mb-6 text-4xl font-black tracking-tight text-slate-900">
        結果
      </h1>

      <p
        v-if="isSaving"
        class="mb-5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-700"
      >
        学習結果を保存しています。
      </p>

      <p
        v-if="saveErrorMessage"
        class="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
      >
        {{ saveErrorMessage }}
      </p>

      <QuizResultSummary :summary="quizStore.summary" />

      <div class="mt-6">
        <AnswerStatusList
          :answers="quizStore.summary.answers"
          :total="quizStore.summary.total"
        />
      </div>

      <div class="mt-8 flex flex-col-reverse gap-4 sm:flex-row sm:justify-end">
        <AppButton
          variant="secondary"
          size="lg"
          :disabled="isSaving"
          @click="goToQuizStart"
        >
          クイズへ戻る
        </AppButton>

        <AppButton
          v-if="missedQuestionIds.length > 0"
          size="lg"
          :disabled="isSaving"
          @click="startMistakeReview"
        >
          間違えた問題を復習する
        </AppButton>
      </div>
    </template>
  </AppLayout>
</template>
