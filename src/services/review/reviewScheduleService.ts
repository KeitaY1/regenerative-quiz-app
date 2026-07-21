/* 回答結果から従来の復習習熟度と表示状態を決定する純粋関数群。 */
import type { MasteryLevel, ReviewStatus } from '@/types/review'
import { addDays, getTodayDateOnly } from '@/utils/date'

export const getStatusByMasteryLevel = (level: MasteryLevel): ReviewStatus => {
  if (level <= 0) return 'weak'
  if (level >= 3) return 'learned'
  return 'reviewing'
}

export const getNextMasteryLevel = (
  currentLevel: MasteryLevel,
  isCorrect: boolean,
): MasteryLevel => {
  // 正解は最大3まで1段階進め、不正解なら弱点として0へ戻す。
  if (isCorrect) {
    return Math.min(currentLevel + 1, 3) as MasteryLevel
  }
  return 0
}
