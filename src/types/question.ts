import type { ChoiceLabel } from './common'

export type QuestionCategory =
  | 'cell_basics'
  | 'culture_environment'
  | 'basic_operations'
  | 'state_evaluation'
  | 'troubleshooting'

export type QuestionType =
  | 'term_identification'
  | 'definition_selection'
  | 'reason_understanding'
  | 'condition_judgment'
  | 'result_prediction'

export type WrongChoiceExplanation = Partial<Record<ChoiceLabel, string>>

export type KeyTerm = {
  term: string
  reading?: string
  description: string
}

export type Question = {
  // DB内部の自動採番ID
  id: number

  // JSON内のカテゴリ別ID
  sourceId: number

  revisionId: string
  category: QuestionCategory
  questionType: QuestionType
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  keyTerms: KeyTerm[]
  wrongChoiceExplanation?: Record<string, string>
}

export type CategorySummary = {
  category: QuestionCategory
  label: string
  description: string
}
