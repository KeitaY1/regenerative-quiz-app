import type { QuizTheme } from '@/types/question'

/**
 * テーマと public/data/questions 配下のJSONファイルを対応づけます。
 * テーマ追加・ファイル名変更時は、このファイルだけを変更すればよい設計にしています。
 */
export const QUESTION_FILE_PATHS: Record<QuizTheme, string> = {
  basic: '/data/questions/basic.json',
  stem_cell: '/data/questions/stem-cell.json',
  ips: '/data/questions/ips-cell.json',
  immune: '/data/questions/immune-inflammation.json',
  cell_culture: '/data/questions/cell-culture.json',
}

export const QUESTION_THEMES = Object.keys(QUESTION_FILE_PATHS) as QuizTheme[]
