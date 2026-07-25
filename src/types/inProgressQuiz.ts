import type { Question } from '@/types/question'
import type { QuizAnswer, QuizMode, QuizStartConfig } from '@/types/quiz'

export const IN_PROGRESS_QUIZ_VERSION = 1 as const

export type QuizSessionScreen = 'question' | 'explanation'

export type InProgressQuizSnapshot = {
  version: typeof IN_PROGRESS_QUIZ_VERSION
  userId: string
  savedAt: string
  screen: QuizSessionScreen
  session: {
    id: string
    mode: QuizMode
    startedAt: string
    config: QuizStartConfig
    questions: Question[]
    answers: QuizAnswer[]
    currentIndex: number
    selectedAnswerIndex: number | null
  }
}
