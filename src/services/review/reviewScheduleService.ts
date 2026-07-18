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
  if (isCorrect) {
    return Math.min(currentLevel + 1, 3) as MasteryLevel
  }
  return 0
}
