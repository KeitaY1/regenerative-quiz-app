import type { ChoiceLabel } from './common'

export type QuizTheme =
  'basic' | 'stem_cell' | 'ips' | 'immune' | 'cell_culture'

export type Difficulty = 'beginner' | 'intermediate' | 'advanced'

export type WrongChoiceExplanation = Partial<Record<ChoiceLabel, string>>

export type Question = {
  id: number

  /**
   * DB上の問題revision IDです。
   *
   * 問題JSONから読み込む旧データとの互換性のため、
   * optionalにしています。
   */
  revisionId?: string

  theme: QuizTheme
  difficulty: Difficulty
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  wrongChoiceExplanation?: WrongChoiceExplanation
}

export type ThemeSummary = {
  theme: QuizTheme
  label: string
  description: string
}
