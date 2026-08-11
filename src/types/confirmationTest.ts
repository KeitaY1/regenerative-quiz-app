import type { Question, QuestionCategory } from './question'
import type { ChoiceOrderVersion } from './quiz'

export type ConfirmationTestState = 'not_started' | 'in_progress' | 'submitted'
export type ConfirmationTestOperationStatus = 'idle' | 'loading' | 'success' | 'error'
export type ConfirmationTestSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export type ConfirmationTestRecentResult = {
  attemptId: string
  weekKey: string
  submittedAt: string
  correctCount: number
  questionCount: number
  correctRate: number
}

export type ConfirmationTestOverview = {
  state: ConfirmationTestState
  attemptId: string | null
  answeredCount: number
  questionCount: number
  submittedAt: string | null
  currentResult: {
    correctCount: number
    questionCount: number
    correctRate: number
  } | null
  startsAt: string
  endsAt: string
  recentResults: ConfirmationTestRecentResult[]
}

export type ConfirmationTestAttemptQuestion = {
  id: string
  questionId: number
  revisionId: string
  order: number
  category: QuestionCategory
  question: string
  choices: string[]
  selectedAnswerIndex: number | null
}

export type ConfirmationTestAttempt = {
  attemptId: string
  status: 'in_progress'
  choiceOrderVersion: ChoiceOrderVersion
  startedAt: string
  startsAt: string
  endsAt: string
  questionCount: number
  answeredCount: number
  questions: ConfirmationTestAttemptQuestion[]
}

export type ConfirmationTestStartResponse =
  ConfirmationTestAttempt | { status: 'submitted'; attemptId: string }

export type ConfirmationTestCategoryStat = {
  category: QuestionCategory
  correctCount: number
  questionCount: number
  correctRate: number
}

export type ConfirmationTestResultQuestion = Question & {
  confirmationTestQuestionId: string
  revisionNumber: number
  order: number
  selectedAnswerIndex: number
}

export type ConfirmationTestResult = {
  attemptId: string
  weekKey: string
  submittedAt: string
  choiceOrderVersion: ChoiceOrderVersion
  correctCount: number
  questionCount: number
  correctRate: number
  categoryStats: ConfirmationTestCategoryStat[]
  weakCategories: QuestionCategory[]
  recentResults: ConfirmationTestRecentResult[]
  questions: ConfirmationTestResultQuestion[]
}
