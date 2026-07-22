import { useRouter } from 'vue-router'
import { ROUTES } from '@/router/routes'
import { useQuizStore } from '@/stores/quizStore'

export const useQuizSessionExit = () => {
  const router = useRouter()
  const quizStore = useQuizStore()

  const exitQuiz = async (): Promise<void> => {
    const confirmed = window.confirm('クイズを途中でやめますか？\n現在の回答内容は保存されません。')

    if (!confirmed) {
      return
    }

    quizStore.resetQuiz()
    await router.push(ROUTES.QUIZ_START)
  }

  return {
    exitQuiz,
  }
}
