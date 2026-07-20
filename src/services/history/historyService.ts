import { THEME_LABELS, getDifficultyFilterLabel } from '@/constants/quiz'
import type {
  History,
  HistoryAnswer,
  RecentHistoryListItem,
  WeakTheme,
} from '@/types/history'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import type { QuizSession, QuizSummary } from '@/types/quiz'
import { calculateRate } from '@/utils/number'
import {
  daysBetweenDateOnly,
  getWeekRange,
  isWithin,
  toDateOnly,
} from '@/utils/date'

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

export type HistoryQuestionResolution =
  | {
      source: 'snapshot' | 'current'
      question: Question
    }
  | {
      source: 'unavailable'
      question: null
    }

export const createHistoryFromSession = (
  session: QuizSession,
  summary: QuizSummary,
): History => {
  const questionMap = new Map(
    session.questions.map((question) => [question.id, question]),
  )

  return {
    id: session.id,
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
      question: questionMap.get(answer.questionId),
    })),
  }
}

export const upsertHistory = (
  histories: History[],
  history: History,
): History[] => {
  const withoutSameSession = histories.filter(
    (item) => item.sessionId !== history.sessionId,
  )

  return [history, ...withoutSameSession]
}

export const sortHistoriesByNewest = (histories: History[]): History[] => {
  return [...histories].sort((first, second) => {
    return (
      new Date(second.completedAt).getTime() -
      new Date(first.completedAt).getTime()
    )
  })
}

const isAnswerConsistentWithQuestion = (
  answer: HistoryAnswer,
  question: Question,
): boolean => {
  const selectedAnswerIndex = answer.selectedAnswerIndex
  const correctAnswerIndex = question.answerIndex

  return (
    question.id === answer.questionId &&
    Array.isArray(question.choices) &&
    question.choices.every((choice) => typeof choice === 'string') &&
    Number.isInteger(selectedAnswerIndex) &&
    selectedAnswerIndex >= 0 &&
    selectedAnswerIndex < question.choices.length &&
    Number.isInteger(correctAnswerIndex) &&
    correctAnswerIndex >= 0 &&
    correctAnswerIndex < question.choices.length &&
    answer.answerIndex === correctAnswerIndex &&
    answer.isCorrect === (selectedAnswerIndex === correctAnswerIndex)
  )
}

export const resolveHistoryQuestion = (
  answer: HistoryAnswer,
  currentQuestionById: ReadonlyMap<number, Question>,
): HistoryQuestionResolution => {
  if (answer.question) {
    return isAnswerConsistentWithQuestion(answer, answer.question)
      ? {
          source: 'snapshot',
          question: answer.question,
        }
      : {
          source: 'unavailable',
          question: null,
        }
  }

  // スナップショットがない互換履歴だけ現在版で補完する。
  // indexや正誤が一致しない場合は、別revisionの選択肢本文を回答へ結び付けない。
  const currentQuestion = currentQuestionById.get(answer.questionId)

  if (
    !currentQuestion ||
    !isAnswerConsistentWithQuestion(answer, currentQuestion)
  ) {
    return {
      source: 'unavailable',
      question: null,
    }
  }

  return {
    source: 'current',
    question: currentQuestion,
  }
}

export const getQuestionsForHistory = (
  history: History,
  questionMap: Map<number, Question>,
): Question[] => {
  return history.answers.flatMap((answer) => {
    const { question } = resolveHistoryQuestion(answer, questionMap)

    return question ? [question] : []
  })
}

const matchesPeriod = (
  history: History,
  period: HistoryPeriodFilter,
  baseDate: Date,
): boolean => {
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
        questions.some(
          (question) => question.difficulty === condition.difficulty,
        )

      return matchesTheme && matchesDifficulty
    }),
  )
}

export const getTotalAnswerCount = (histories: History[]): number => {
  return histories.reduce((total, history) => total + history.questionCount, 0)
}

export const getHistoryThemeLabel = (
  history: History,
  questionMap: Map<number, Question>,
): string => {
  const themes = [
    ...new Set(
      getQuestionsForHistory(history, questionMap).map(
        (question) => question.theme,
      ),
    ),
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

export const getHistoryDifficultyLabel = (
  history: History,
  questionMap: Map<number, Question>,
): string => {
  const difficulties = [
    ...new Set(
      getQuestionsForHistory(history, questionMap).map(
        (question) => question.difficulty,
      ),
    ),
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

export const getHistoryModeLabel = (history: History): string => {
  const labels: Record<History['mode'], string> = {
    normal: '通常クイズ',
    review: '復習クイズ',
    mistake_review: '今日間違えた問題の復習',
  }

  return labels[history.mode]
}

export const getWeeklyAnswerCount = (
  histories: History[],
  baseDate = new Date(),
): number => {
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

export const getRecentHistoryItems = (
  histories: History[],
  limit = 5,
): RecentHistoryListItem[] => {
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
        themeLabel:
          history.themes.length === 1
            ? THEME_LABELS[history.themes[0]]
            : 'すべて',
        questionCount: history.questionCount,
        correctRate: history.correctRate,
        resultLabel,
      }
    })
}

export const getWeakThemes = (
  histories: History[],
  minAnswers = 3,
): WeakTheme[] => {
  const map = new Map<
    QuizTheme,
    {
      answerCount: number
      correctCount: number
    }
  >()

  histories.forEach((history) => {
    history.answers.forEach((answer) => {
      const theme =
        answer.question?.theme ??
        (history.themes.length === 1 ? history.themes[0] : null)

      if (!theme) {
        return
      }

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
    .sort((first, second) => first.correctRate - second.correctRate)
    .slice(0, 3)
}

export const getLearningStreakDays = (
  histories: History[],
  today = toDateOnly(new Date()),
): number => {
  const learnedDates = [
    ...new Set(
      histories.map((history) => toDateOnly(new Date(history.completedAt))),
    ),
  ]
    .sort()
    .reverse()

  if (learnedDates.length === 0) {
    return 0
  }

  let streak = 0
  let expected = today

  for (const date of learnedDates) {
    const difference = daysBetweenDateOnly(date, expected)

    if (difference !== 0) {
      break
    }

    streak += 1

    const expectedDate = new Date(`${expected}T00:00:00`)

    expectedDate.setDate(expectedDate.getDate() - 1)

    expected = toDateOnly(expectedDate)
  }

  return streak
}

export const getDifficultyLabelForHistory = (history: History): string => {
  return getDifficultyFilterLabel(history.difficulty)
}
