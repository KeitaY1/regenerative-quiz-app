import type { DifficultyFilter, QuizAnswer, QuizMode } from '@/types/quiz'
import type { Question, QuizTheme } from '@/types/question'

export type HistoryAnswer = QuizAnswer & {
  order: number

  /**
   * 回答時点の問題スナップショットです。
   */
  question?: Question
}

export type History = {
  id: string
  sessionId: string
  mode: QuizMode
  completedAt: string
  themes: QuizTheme[]
  difficulty: DifficultyFilter
  questionCount: number
  correctCount: number
  correctRate: number
  answers: HistoryAnswer[]
}

export type WeakTheme = {
  theme: QuizTheme
  label: string
  answerCount: number
  correctCount: number
  correctRate: number
}

export type RecentHistoryListItem = {
  id: string
  completedAt: string
  themeLabel: string
  questionCount: number
  correctRate: number
  resultLabel: '良好' | '要復習' | '復習推奨'
}
