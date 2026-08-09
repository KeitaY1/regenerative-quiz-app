export const QUESTION_CATEGORY_CODES = [
  'cell_basics',
  'culture_environment',
  'basic_operations',
  'state_evaluation',
  'troubleshooting',
] as const

export type QuestionCategoryCode = (typeof QUESTION_CATEGORY_CODES)[number]
