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
        <header class="mb-4 sm:mb-5">
          <h1 class="text-2xl font-black tracking-tight text-slate-950 md:text-3xl">クイズ</h1>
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

          <div class="mt-6 flex justify-end border-t border-slate-100 pt-5">
            <AppButton
              class="w-full sm:w-auto sm:min-w-44"
              :disabled="quizStore.selectedAnswerIndex === null"
              @click="submitAnswer"
            >
              解答する
              <span aria-hidden="true">→</span>
            </AppButton>
          </div>
        </QuizQuestionCard>

        <!-- セッションを破棄する操作は、解答より優先度を下げて問題カードの外へ置く。 -->
        <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-between">
          <AppButton class="w-full sm:w-auto" variant="ghost" @click="stopQuiz">
            ↪ 途中でやめる
          </AppButton>

          <AppButton class="w-full sm:w-auto" variant="secondary" @click="finishQuiz">
            クイズを終了
          </AppButton>
        </div>
      </div>
    </template>
  </AppLayout>
</template>
