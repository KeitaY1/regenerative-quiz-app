<script setup lang="ts">
/* Quiz Storeの現在問題を表示し、選択した回答を確定して解説画面へ渡す画面。 */
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppButton from '@/components/common/AppButton.vue'
import BookmarkButton from '@/components/bookmark/BookmarkButton.vue'
import QuizChoiceList from '@/components/quiz/QuizChoiceList.vue'
import QuizQuestionCard from '@/components/quiz/QuizQuestionCard.vue'
import { useQuizSessionExit } from '@/composables/useQuizSessionExit'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'
import { useQuizStore } from '@/stores/quizStore'

const router = useRouter()
const authStore = useAuthStore()
const quizStore = useQuizStore()
const { exitQuiz } = useQuizSessionExit()

onMounted(() => {
  // 起動時にStoreが空でも復元候補があれば、開始画面へ戻す前に利用者の選択を待つ。
  if (!quizStore.currentQuestion && quizStore.hasRecoverableQuiz) {
    quizStore.showRecoveryPrompt()
    return
  }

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
        <header class="mb-4 hidden lg:block">
          <h1 class="text-2xl font-black tracking-tight text-slate-950 md:text-3xl">クイズ</h1>
        </header>

        <QuizQuestionCard
          :question="quizStore.currentQuestion"
          :current-number="quizStore.currentNumber"
          :total="quizStore.totalQuestionCount"
        >
          <template #bookmark>
            <BookmarkButton
              v-if="authStore.isAuthenticated"
              :question-id="quizStore.currentQuestion.id"
              size="sm"
            />
          </template>

          <div class="mt-6">
            <QuizChoiceList
              :choices="quizStore.currentDisplayChoices"
              :selected-original-index="quizStore.selectedAnswerIndex"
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
        <div class="mt-4 hidden gap-2 lg:flex lg:justify-between">
          <AppButton variant="ghost" @click="exitQuiz"> ↪ 途中でやめる </AppButton>

          <AppButton variant="secondary" @click="finishQuiz"> クイズを終了 </AppButton>
        </div>
      </div>
    </template>
  </AppLayout>
</template>
