<script setup lang="ts">
/* 完了セッションの集計を表示し、履歴APIへの保存と間違い問題の再出題を行う結果画面。 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AnswerStatusList from '@/components/quiz/AnswerStatusList.vue'
import QuizResultSummary from '@/components/quiz/QuizResultSummary.vue'
import { ROUTES } from '@/router/routes'
import { useHistoryStore } from '@/stores/historyStore'
import { useQuizStore } from '@/stores/quizStore'

const router = useRouter()
const quizStore = useQuizStore()

// 同じコンポーネント内でonMounted相当の保存処理が重なっても、同一セッションを再送しない。
const savedSessionId = ref<string | null>(null)

const isSaving = ref(false)

const saveErrorMessage = ref('')

onMounted(async () => {
  // 未完了セッションの直リンクでは、履歴へ不完全な回答を保存しない。
  if (!quizStore.session || !quizStore.summary) {
    // 進行中データがある場合は開始画面へ逃がさず、共通モーダルで復元先を選ばせる。
    if (quizStore.hasRecoverableQuiz) {
      quizStore.showRecoveryPrompt()
      return
    }

    await router.replace(ROUTES.QUIZ_START)

    return
  }

  if (savedSessionId.value === quizStore.session.id) {
    return
  }

  // 開始時にゲストだったセッションは、途中でログインしても保存処理へ進めない。
  if (!quizStore.canPersistSession) {
    return
  }

  isSaving.value = true
  saveErrorMessage.value = ''

  try {
    // Storeへ楽観反映した後、Netlify Functionで回答スナップショットを永続化する。
    const historyStore = useHistoryStore()
    const isSaved = await historyStore.addSessionHistory(quizStore.session, quizStore.summary)

    if (isSaved) {
      savedSessionId.value = quizStore.session.id
      quizStore.markSessionHistorySaved()
    }
  } catch (error) {
    console.error('[ResultView] 学習結果を保存できませんでした。', error)

    saveErrorMessage.value =
      error instanceof Error ? error.message : '学習結果を保存できませんでした。'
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
  const started = await quizStore.startReviewQuiz(missedQuestionIds.value, 'mistake_review')

  if (started) {
    await router.push(ROUTES.QUIZ)
  }
}
</script>

<template>
  <AppLayout>
    <template v-if="quizStore.summary">
      <div class="mx-auto w-full max-w-5xl">
        <h1 class="mb-6 text-3xl font-black tracking-tight text-slate-900 md:text-4xl">結果</h1>

        <AppAlert v-if="isSaving" tone="info" class="mb-5"> 学習結果を保存しています。 </AppAlert>

        <AppAlert v-if="saveErrorMessage" class="mb-5">
          {{ saveErrorMessage }}
        </AppAlert>

        <QuizResultSummary :summary="quizStore.summary" />

        <div class="mt-5">
          <AnswerStatusList :answers="quizStore.summary.answers" :total="quizStore.summary.total" />
        </div>

        <div class="mt-6 flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
          <AppButton
            v-if="quizStore.canPersistSession && missedQuestionIds.length > 0"
            size="lg"
            class="w-full sm:w-auto"
            :disabled="isSaving"
            @click="startMistakeReview"
          >
            間違えた問題を復習する
          </AppButton>

          <AppButton
            variant="secondary"
            size="lg"
            class="w-full sm:w-auto"
            :disabled="isSaving"
            @click="goToQuizStart"
          >
            クイズへ戻る
          </AppButton>
        </div>
      </div>
    </template>
  </AppLayout>
</template>
