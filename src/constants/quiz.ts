import type { SelectOption } from '@/types/common'
import type { QuestionCategory } from '@/types/question'

export const CHOICE_LABELS = ['A', 'B', 'C', 'D'] as const

export const QUESTION_CATEGORIES: QuestionCategory[] = [
  'cell_basics',
  'culture_environment',
  'basic_operations',
  'state_evaluation',
  'troubleshooting',
]

export const CATEGORY_LABELS: Record<QuestionCategory, string> = {
  cell_basics: '細胞の基礎',
  culture_environment: '培養環境',
  basic_operations: '基本操作',
  state_evaluation: '状態評価',
  troubleshooting: 'トラブル対応',
}

export const CATEGORY_DESCRIPTIONS: Record<QuestionCategory, string> = {
  cell_basics: '細胞の種類、増殖、細胞死などの基礎を学びます。',
  culture_environment: '培地、温度、pH、CO₂などの培養条件を学びます。',
  basic_operations: '播種、継代、培地交換、凍結保存などを学びます。',
  state_evaluation: '細胞密度、形態、生存率、増殖状態などを学びます。',
  troubleshooting: '増殖不良、接着不良、コンタミなどの原因と対応を学びます。',
}

export const CATEGORY_OPTIONS: SelectOption<QuestionCategory | 'all'>[] = [
  { value: 'all', label: '全カテゴリ', description: 'すべてのカテゴリから出題します。' },
  ...QUESTION_CATEGORIES.map((category) => ({
    value: category,
    label: CATEGORY_LABELS[category],
    description: CATEGORY_DESCRIPTIONS[category],
  })),
]

export const QUESTION_COUNT_OPTIONS = [5, 10, 20, 30] as const

export const getCategoryLabel = (category: QuestionCategory | 'all'): string => {
  if (category === 'all') return '全カテゴリ'
  return CATEGORY_LABELS[category]
}
