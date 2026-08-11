import type { QuestionCategory } from './question'
import type { QuizMode } from './quiz'

type LearningHistoryBase = {
  id: string
  completedAt: string
  categories: QuestionCategory[]
  questionCount: number
  correctCount: number
  correctRate: number
}

export type LearningHistoryItem =
  | (LearningHistoryBase & { kind: 'quiz'; mode: QuizMode })
  | (LearningHistoryBase & { kind: 'confirmation_test'; weekKey: string })

export type LearningHistoryKindFilter = 'all' | LearningHistoryItem['kind']
