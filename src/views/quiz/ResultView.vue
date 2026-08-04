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
const historyStore = useHistoryStore()

const isStartingReview = ref(false)

const isReturningToQuizStart = ref(false)

const navigationErrorMessage = ref('')

const currentHistorySaveStatus = computed(() => {
  return historyStore.historySaveSessionId === quizStore.session?.id
    ? historyStore.historySaveStatus
    : 'idle'
})

const saveHistory = async (): Promise<void> => {
  const session = quizStore.session
  const summary = quizStore.summary

  if (!session || !summary || !quizStore.canPersistSession) {
    return
  }

  try {
    // Storeで進行中Promiseと成功済みsessionIdを共有し、画面再表示時の二重保存を防ぐ。
    const isSaved = await historyStore.addSessionHistory(session, summary)

    if (isSaved) {
      quizStore.markSessionHistorySaved()
    }
  } catch {
    // 利用者向けの失敗状態と再試行可否は、画面遷移後も残るStoreで管理する。
  }
}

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

  // 開始時にゲストだったセッションは、途中でログインしても保存処理へ進めない。
  if (!quizStore.canPersistSession) {
    return
  }

  // 履歴保存は結果画面の閲覧・遷移を止めず、Store側で画面を離れた後も継続する。
  void saveHistory()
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
  if (isReturningToQuizStart.value || isStartingReview.value) {
    return
  }

  isReturningToQuizStart.value = true
  navigationErrorMessage.value = ''

  try {
    quizStore.resetQuiz()
    await router.push(ROUTES.QUIZ_START)
  } finally {
    isReturningToQuizStart.value = false
  }
}

const startMistakeReview = async (): Promise<void> => {
  if (isStartingReview.value || isReturningToQuizStart.value) {
    return
  }

  isStartingReview.value = true
  navigationErrorMessage.value = ''

  try {
    // 不正解問題は完了セッション内に揃っているため、履歴APIの完了を待たずに開始できる。
    const started = await quizStore.startReviewQuiz(
      missedQuestionIds.value,
      'mistake_review',
    )

    if (started) {
      await router.push(ROUTES.QUIZ)
      return
    }

    navigationErrorMessage.value =
      quizStore.errorMessage || '復習クイズを開始できませんでした。'
  } finally {
    isStartingReview.value = false
  }
}
</script>

<template>
  <AppLayout>
    <template v-if="quizStore.summary">
      <div class="mx-auto w-full max-w-5xl">
        <h1 class="mb-6 text-3xl font-black tracking-tight text-slate-900 md:text-4xl">結果</h1>

        <div
          v-if="quizStore.canPersistSession"
          class="mb-5 min-h-14"
          aria-live="polite"
        >
          <AppAlert v-if="currentHistorySaveStatus === 'loading'" tone="info">
            学習結果を保存しています...
          </AppAlert>

          <AppAlert v-else-if="currentHistorySaveStatus === 'success'" tone="success">
            学習結果を保存しました
          </AppAlert>

          <AppAlert v-else-if="currentHistorySaveStatus === 'error'">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span>
                {{ historyStore.historySaveErrorMessage || '学習結果を保存できませんでした。' }}
              </span>
              <AppButton variant="secondary" size="sm" @click="saveHistory">
                再試行
              </AppButton>
            </div>
          </AppAlert>
        </div>

        <AppAlert v-if="navigationErrorMessage" class="mb-5">
          {{ navigationErrorMessage }}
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
            :disabled="isReturningToQuizStart"
            :loading="isStartingReview"
            loading-label="復習を準備しています..."
            @click="startMistakeReview"
          >
            間違えた問題を復習する
          </AppButton>

          <AppButton
            variant="secondary"
            size="lg"
            class="w-full sm:w-auto"
            :disabled="isStartingReview"
            :loading="isReturningToQuizStart"
            loading-label="戻っています..."
            @click="goToQuizStart"
          >
            クイズへ戻る
          </AppButton>
        </div>
      </div>
    </template>
  </AppLayout>
</template>
