<script setup lang="ts">
/* Quiz Storeの現在問題を表示し、選択した回答を確定して解説画面へ渡す画面。 */
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppButton from '@/components/common/AppButton.vue'
import BookmarkButton from '@/components/bookmark/BookmarkButton.vue'
import QuizChoiceList from '@/components/quiz/QuizChoiceList.vue'
import QuizQuestionCard from '@/components/quiz/QuizQuestionCard.vue'
import { ROUTES } from '@/router'
import { useQuizStore } from '@/stores/quizStore'

const router = useRouter()
const quizStore = useQuizStore()

onMounted(() => {
  // セッションなしの直リンクでは問題を表示できないため、開始画面へ戻す。
  if (!quizStore.currentQuestion) {
    router.replace(ROUTES.QUIZ_START)
  }
})

const submitAnswer = async (): Promise<void> => {
  // Storeで正解indexと選択indexを同じQuestionから採点し、解説画面でも再利用する。
  const answer = quizStore.answerCurrentQuestion()

  if (!answer) {
    return
  }

  await router.push(ROUTES.EXPLANATION)
}

/**
 * クイズ開始画面へ戻します。
 */
const stopQuiz = async (): Promise<void> => {
  // 未保存セッションの破棄を伴うため、明示的な確認後にStoreを初期化する。
  const confirmed = window.confirm('クイズを途中でやめますか？\n現在の回答内容は保存されません。')

  if (!confirmed) {
    return
  }

  quizStore.resetQuiz()
  await router.push(ROUTES.QUIZ_START)
}

/**
 * クイズ画面へ戻します。
 */
const finishQuiz = async (): Promise<void> => {
  const confirmed = window.confirm('クイズを終了しますか？\n現在の回答内容は保存されません。')

  if (!confirmed) {
    return
  }

  quizStore.resetQuiz()
  await router.push(ROUTES.HOME)
}
</script>

<template>
  <AppLayout>
    <template v-if="quizStore.currentQuestion">
      <div class="mx-auto w-full max-w-295">
        <!-- ページヘッダー -->
        <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 class="text-3xl font-black tracking-tight text-slate-950 md:text-4xl">クイズ</h1>

          <div class="flex flex-wrap gap-3">
            <AppButton variant="secondary" @click="stopQuiz"> ↪ 途中でやめる </AppButton>

            <button
              type="button"
              class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-app-surface px-5 font-bold text-error transition hover:bg-error-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2"
              @click="finishQuiz"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                class="size-4"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M6 3h12v18l-6-4-6 4z" />
              </svg>

              クイズを終了
            </button>
          </div>
        </header>

        <QuizQuestionCard
          :question="quizStore.currentQuestion"
          :current-number="quizStore.currentNumber"
          :total="quizStore.totalQuestionCount"
        >
          <template #bookmark>
            <BookmarkButton :question-id="quizStore.currentQuestion.id" size="sm" />
          </template>

          <div class="mt-6">
            <QuizChoiceList
              :choices="quizStore.currentQuestion.choices"
              :selected-index="quizStore.selectedAnswerIndex"
              @select="quizStore.selectAnswer"
            />
          </div>

          <div class="mt-7 flex justify-end border-t border-slate-100 pt-5">
            <AppButton :disabled="quizStore.selectedAnswerIndex === null" @click="submitAnswer">
              解答する
            </AppButton>
          </div>
        </QuizQuestionCard>
      </div>
    </template>
  </AppLayout>
</template>
