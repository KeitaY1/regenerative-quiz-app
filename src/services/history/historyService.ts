import { THEME_LABELS, getDifficultyFilterLabel } from '@/constants/quiz'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import type { History, RecentHistoryListItem, WeakTheme } from '@/types/history'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import type { QuizSession, QuizSummary } from '@/types/quiz'
import { createId } from '@/utils/id'
import { calculateRate } from '@/utils/number'
import { daysBetweenDateOnly, getWeekRange, isWithin, toDateOnly } from '@/utils/date'
import { readJsonStorage, writeJsonStorage } from '@/utils/storage'

const RESULT_LABELS = {
  good: '良好',
  review: '要復習',
  recommended: '復習推奨',
} as const

export type HistoryPeriodFilter = 'all' | '7days' | '30days'

export type HistoryThemeFilter = QuizTheme | 'all'

export type HistoryDifficultyFilter = Difficulty | 'all'

export type HistoryFilterCondition = {
  period: HistoryPeriodFilter
  theme: HistoryThemeFilter
  difficulty: HistoryDifficultyFilter
}

export const loadHistories = (): History[] => {
  return readJsonStorage<History[]>(STORAGE_KEYS.LEARNING_HISTORIES, [])
}

export const saveHistories = (histories: History[]): void => {
  writeJsonStorage(STORAGE_KEYS.LEARNING_HISTORIES, histories)
}

export const createHistoryFromSession = (session: QuizSession, summary: QuizSummary): History => {
  return {
    id: createId('history'),
    sessionId: session.id,
    mode: session.mode,
    completedAt: summary.completedAt,
    themes: summary.themes,
    difficulty: session.config.difficulty,
    questionCount: summary.total,
    correctCount: summary.correct,
    correctRate: summary.correctRate,
    answers: session.answers.map((answer, index) => ({
      ...answer,
      order: index + 1,
    })),
  }
}

export const upsertHistory = (histories: History[], history: History): History[] => {
  if (histories.some((item) => item.sessionId === history.sessionId)) {
    return histories
  }

  return [history, ...histories]
}

/**
 * 履歴を実施日時の新しい順に並べます。
 */
export const sortHistoriesByNewest = (histories: History[]): History[] => {
  return [...histories].sort((a, b) => {
    return new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  })
}

/**
 * 履歴に含まれる問題を取得します。
 */
export const getQuestionsForHistory = (
  history: History,
  questionMap: Map<number, Question>,
): Question[] => {
  return history.answers.flatMap((answer) => {
    const question = questionMap.get(answer.questionId)

    return question ? [question] : []
  })
}

/**
 * 履歴が指定期間内にあるか判定します。
 */
const matchesPeriod = (history: History, period: HistoryPeriodFilter, baseDate: Date): boolean => {
  if (period === 'all') {
    return true
  }

  const target = new Date(history.completedAt)

  if (Number.isNaN(target.getTime())) {
    return false
  }

  const start = new Date(baseDate)
  start.setHours(0, 0, 0, 0)

  const days = period === '7days' ? 7 : 30

  start.setDate(start.getDate() - (days - 1))

  const end = new Date(baseDate)
  end.setHours(23, 59, 59, 999)

  return target >= start && target <= end
}

/**
 * 学習履歴を期間・テーマ・難易度で絞り込みます。
 *
 * テーマと難易度は、現在の問題JSONに含まれる情報を使って
 * 判定します。
 */
export const filterHistories = (
  histories: History[],
  condition: HistoryFilterCondition,
  questionMap: Map<number, Question>,
  baseDate = new Date(),
): History[] => {
  return sortHistoriesByNewest(
    histories.filter((history) => {
      if (!matchesPeriod(history, condition.period, baseDate)) {
        return false
      }

      const questions = getQuestionsForHistory(history, questionMap)

      const matchesTheme =
        condition.theme === 'all' ||
        questions.some((question) => question.theme === condition.theme)

      const matchesDifficulty =
        condition.difficulty === 'all' ||
        questions.some((question) => question.difficulty === condition.difficulty)

      return matchesTheme && matchesDifficulty
    }),
  )
}

/**
 * 絞り込み後の合計回答数を計算します。
 */
export const getTotalAnswerCount = (histories: History[]): number => {
  return histories.reduce((total, history) => total + history.questionCount, 0)
}

/**
 * 履歴内のテーマ表示を生成します。
 */
export const getHistoryThemeLabel = (
  history: History,
  questionMap: Map<number, Question>,
): string => {
  const themes = [
    ...new Set(getQuestionsForHistory(history, questionMap).map((question) => question.theme)),
  ]

  if (themes.length === 0) {
    if (history.themes.length === 1) {
      return THEME_LABELS[history.themes[0]]
    }

    return 'すべて'
  }

  if (themes.length === 1) {
    return THEME_LABELS[themes[0]]
  }

  return 'すべて'
}

/**
 * 履歴内の難易度表示を生成します。
 */
export const getHistoryDifficultyLabel = (
  history: History,
  questionMap: Map<number, Question>,
): string => {
  const difficulties = [
    ...new Set(getQuestionsForHistory(history, questionMap).map((question) => question.difficulty)),
  ]

  if (difficulties.length === 1) {
    const labels: Record<Difficulty, string> = {
      beginner: '初級',
      intermediate: '中級',
      advanced: '上級',
    }

    return labels[difficulties[0]]
  }

  if (difficulties.length > 1) {
    return '指定しない'
  }

  return getDifficultyFilterLabel(history.difficulty)
}

/**
 * 学習種別の表示名を取得します。
 */
export const getHistoryModeLabel = (history: History): string => {
  const labels: Record<History['mode'], string> = {
    normal: '通常クイズ',
    review: '復習クイズ',
    mistake_review: '今日間違えた問題の復習',
  }

  return labels[history.mode]
}

export const getWeeklyAnswerCount = (histories: History[], baseDate = new Date()): number => {
  const { start, end } = getWeekRange(baseDate)

  return histories
    .filter((history) => isWithin(history.completedAt, start, end))
    .reduce((sum, history) => sum + history.questionCount, 0)
}

export const getPreviousWeeklyAnswerCount = (
  histories: History[],
  baseDate = new Date(),
): number => {
  const current = getWeekRange(baseDate)

  const previousBase = new Date(current.start)

  previousBase.setDate(previousBase.getDate() - 1)

  return getWeeklyAnswerCount(histories, previousBase)
}

export const getRecentHistoryItems = (histories: History[], limit = 5): RecentHistoryListItem[] => {
  return sortHistoriesByNewest(histories)
    .slice(0, limit)
    .map((history) => {
      const resultLabel =
        history.correctRate >= 75
          ? RESULT_LABELS.good
          : history.correctRate >= 60
            ? RESULT_LABELS.recommended
            : RESULT_LABELS.review

      return {
        id: history.id,
        completedAt: history.completedAt,
        themeLabel: history.themes.length === 1 ? THEME_LABELS[history.themes[0]] : 'すべて',
        questionCount: history.questionCount,
        correctRate: history.correctRate,
        resultLabel,
      }
    })
}

export const getWeakThemes = (histories: History[], minAnswers = 3): WeakTheme[] => {
  const map = new Map<
    QuizTheme,
    {
      answerCount: number
      correctCount: number
    }
  >()

  histories.forEach((history) => {
    history.answers.forEach((answer) => {
      if (history.themes.length !== 1) {
        return
      }

      const theme = history.themes[0]

      const current = map.get(theme) ?? {
        answerCount: 0,
        correctCount: 0,
      }

      current.answerCount += 1

      if (answer.isCorrect) {
        current.correctCount += 1
      }

      map.set(theme, current)
    })
  })

  return [...map.entries()]
    .map(([theme, value]) => ({
      theme,
      label: THEME_LABELS[theme],
      answerCount: value.answerCount,
      correctCount: value.correctCount,
      correctRate: calculateRate(value.correctCount, value.answerCount),
    }))
    .filter((item) => item.answerCount >= minAnswers)
    .sort((a, b) => a.correctRate - b.correctRate)
    .slice(0, 3)
}

export const getLearningStreakDays = (
  histories: History[],
  today = toDateOnly(new Date()),
): number => {
  const learnedDates = [
    ...new Set(histories.map((history) => toDateOnly(new Date(history.completedAt)))),
  ]
    .sort()
    .reverse()

  if (learnedDates.length === 0) {
    return 0
  }

  let streak = 0
  let expected = today

  for (const date of learnedDates) {
    const diff = daysBetweenDateOnly(date, expected)

    if (diff === 0) {
      streak += 1

      const expectedDate = new Date(`${expected}T00:00:00`)

      expectedDate.setDate(expectedDate.getDate() - 1)

      expected = toDateOnly(expectedDate)

      continue
    }

    break
  }

  return streak
}

export const getDifficultyLabelForHistory = (history: History): string => {
  return getDifficultyFilterLabel(history.difficulty)
}
