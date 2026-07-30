import type { Question, QuizTheme } from './question'

export type DifficultyFilter = 'all' | 'beginner' | 'intermediate_or_advanced'

export type QuizMode = 'normal' | 'review' | 'mistake_review'

export type QuizSessionOwner =
  | {
      type: 'guest'
    }
  | {
      type: 'authenticated'
      userId: string
    }

export type QuizStartConfig = {
  theme: QuizTheme | 'all'
  difficulty: DifficultyFilter
  questionCount: number
}

export type QuizAnswer = {
  questionId: number
  selectedAnswerIndex: number
  answerIndex: number
  isCorrect: boolean
  answeredAt: string
}

export type QuizSession = {
  id: string
  owner: QuizSessionOwner
  mode: QuizMode
  startedAt: string
  completedAt?: string
  config: QuizStartConfig
  questions: Question[]
  answers: QuizAnswer[]
  currentIndex: number
  selectedAnswerIndex: number | null
  isCompleted: boolean
}

export type QuizSummary = {
  sessionId: string
  mode: QuizMode
  startedAt: string
  completedAt: string
  total: number
  correct: number
  incorrect: number
  correctRate: number
  themes: QuizTheme[]
  difficultyLabel: string
  answers: QuizAnswer[]
}

export type QuestionResult = QuizAnswer & {
  order: number
  question: Question
}
