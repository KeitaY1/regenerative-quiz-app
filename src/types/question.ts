import type { ChoiceLabel } from './common'

export type QuestionCategory =
  | 'cell_basics'
  | 'culture_environment'
  | 'basic_operations'
  | 'state_evaluation'
  | 'troubleshooting'

export type WrongChoiceExplanation = Partial<Record<ChoiceLabel, string>>

export type Question = {
  id: number

  revisionId: string
  category: QuestionCategory
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  wrongChoiceExplanation?: WrongChoiceExplanation
}

export type CategorySummary = {
  category: QuestionCategory
  label: string
  description: string
}
