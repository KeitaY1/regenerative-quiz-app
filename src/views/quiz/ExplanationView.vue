<script setup lang="ts">
/* 直前に確定した回答と同じQuestionを使い、正誤・選択肢・解説を表示する画面。 */
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import QuizExplanation from '@/components/quiz/QuizExplanation.vue'
import { ROUTES } from '@/router/routes'
import { useQuizStore } from '@/stores/quizStore'

const router = useRouter()
const quizStore = useQuizStore()

onMounted(() => {
  // 解説状態を復元できる場合は、未初期化のStoreを理由に先にリダイレクトしない。
  if ((!quizStore.currentQuestion || !quizStore.currentAnswer) && quizStore.hasRecoverableQuiz) {
    quizStore.showRecoveryPrompt()
    return
  }

  // 問題または回答が欠けた直リンクでは、異なるセッション情報を表示せず開始画面へ戻す。
  if (!quizStore.currentQuestion || !quizStore.currentAnswer) {
    router.replace(ROUTES.QUIZ_START)
  }
})

const handleNext = async (): Promise<void> => {
  if (quizStore.isLastQuestion) {
    // 最終問題だけ完了日時を確定し、結果画面で履歴保存できる状態にする。
    quizStore.completeQuiz()
    await router.push(ROUTES.RESULT)
    return
  }

  // 次の問題へ進めてから画面を戻し、QuizViewが更新後のcurrentQuestionを描画する。
  quizStore.goToNextQuestion()
  await router.push(ROUTES.QUIZ)
}
</script>

<template>
  <AppLayout>
    <template v-if="quizStore.currentQuestion && quizStore.currentAnswer">
      <div class="mx-auto w-full max-w-295">
        <QuizExplanation
          :question="quizStore.currentQuestion"
          :answer="quizStore.currentAnswer"
          :display-choices="quizStore.currentDisplayChoices"
          :current-number="quizStore.currentNumber"
          :total="quizStore.totalQuestionCount"
          :is-last="quizStore.isLastQuestion"
          :is-review-addition-confirmed="quizStore.isSessionHistorySaved"
          @next="handleNext"
        />
      </div>
    </template>
  </AppLayout>
</template>
