<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import QuizExplanation from '@/components/quiz/QuizExplanation.vue'
import { ROUTES } from '@/router'
import { useQuizStore } from '@/stores/quizStore'

const router = useRouter()
const quizStore = useQuizStore()

onMounted(() => {
  if (!quizStore.currentQuestion || !quizStore.currentAnswer) {
    router.replace(ROUTES.QUIZ_START)
  }
})

const handleNext = async (): Promise<void> => {
  if (quizStore.isLastQuestion) {
    quizStore.completeQuiz()
    await router.push(ROUTES.RESULT)
    return
  }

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
          :current-number="quizStore.currentNumber"
          :total="quizStore.totalQuestionCount"
          :is-last="quizStore.isLastQuestion"
          @next="handleNext"
        />
      </div>
    </template>
  </AppLayout>
</template>
