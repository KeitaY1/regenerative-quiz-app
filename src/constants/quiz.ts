import type { SelectOption } from '@/types/common'
import type { Difficulty, QuizTheme } from '@/types/question'
import type { DifficultyFilter } from '@/types/quiz'

export const CHOICE_LABELS = ['A', 'B', 'C', 'D'] as const

export const THEME_LABELS: Record<QuizTheme, string> = {
  basic: '再生医療の基礎',
  cell_culture: '細胞培養',
  stem_cell: '幹細胞',
  ips: 'iPS細胞',
  immune: '免疫・炎症',
}

export const THEME_DESCRIPTIONS: Record<QuizTheme, string> = {
  basic: '再生医療の定義、目的、実用例を学びます。',
  cell_culture: '培地、継代、コンタミ、培養条件を学びます。',
  stem_cell: '幹細胞の性質、分化、自己複製を学びます。',
  ips: 'iPS細胞の作製、特徴、安全性を学びます。',
  immune: '免疫反応、炎症、サイトカインを学びます。',
}

export const THEME_OPTIONS: SelectOption<QuizTheme | 'all'>[] = [
  { value: 'all', label: 'すべて', description: '全テーマから出題します。' },
  ...Object.entries(THEME_LABELS).map(([value, label]) => ({
    value: value as QuizTheme,
    label,
    description: THEME_DESCRIPTIONS[value as QuizTheme],
  })),
]

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: '初級',
  intermediate: '中級',
  advanced: '上級',
}

export const DIFFICULTY_FILTER_OPTIONS: SelectOption<DifficultyFilter>[] = [
  { value: 'all', label: '指定しない', description: 'すべての難易度から出題されます。' },
  { value: 'beginner', label: '初級', description: '基本概念を中心に出題します。' },
  {
    value: 'intermediate_or_advanced',
    label: '中級・上級',
    description: '理由や判断軸を問う問題を中心に出題します。',
  },
]

export const QUESTION_COUNT_OPTIONS = [5, 10, 15] as const

export const getThemeLabel = (theme: QuizTheme | 'all'): string => {
  if (theme === 'all') return 'すべて'
  return THEME_LABELS[theme]
}

export const getDifficultyLabel = (difficulty: Difficulty): string => {
  return DIFFICULTY_LABELS[difficulty]
}

export const getDifficultyFilterLabel = (difficulty: DifficultyFilter): string => {
  return (
    DIFFICULTY_FILTER_OPTIONS.find((option) => option.value === difficulty)?.label ?? '指定しない'
  )
}
