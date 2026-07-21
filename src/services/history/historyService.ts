/*
 * 学習セッション・API履歴を、一覧・詳細・集計画面で使う表示データへ変換するService。
 * 回答時点のスナップショット解決やフィルターをViewから分離し、副作用を持たずに処理する。
 */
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

// 履歴詳細が「回答当時」「互換用の現在版」「表示不能」を明示的に分岐するための結果型。
export type HistoryQuestionResolution =
  | {
      source: 'snapshot' | 'current'
      question: Question
    }
  | {
      source: 'unavailable'
      question: null
    }

/** 完了直後のセッションから、サーバー保存前に表示する履歴と問題スナップショットを作る。 */
export const createHistoryFromSession = (
  session: QuizSession,
  summary: QuizSummary,
): History => {
  // キーは問題ID、値は今回のセッションで回答時に表示したQuestion。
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

// 同一sessionIdの仮履歴と保存済み履歴を二重表示せず、最新値へ置き換える。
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

/**
 * 1回答に表示するQuestionを解決する。
 * 保存済みスナップショットを最優先し、存在しない旧履歴だけ現在カタログを検討する。
 */
export const resolveHistoryQuestion = (
  answer: HistoryAnswer,
  currentQuestionById: ReadonlyMap<number, Question>,
): HistoryQuestionResolution => {
  if (answer.question) {
    // スナップショットがあっても回答indexと矛盾する場合は、誤った本文を表示しない。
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

// 表示可能なQuestionだけを抽出し、履歴一覧のテーマ・難易度フィルターに利用する。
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

/** 期間・テーマ・難易度を順に適用し、表示順を完了日時の降順へ統一する。 */
export const filterHistories = (
  histories: History[],
  condition: HistoryFilterCondition,
  questionMap: Map<number, Question>,
  baseDate = new Date(),
): History[] => {
  // 期間はローカル日付の開始・終了を含む範囲として判定する。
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

// 解決済みQuestionがない互換履歴では、保存済みセッション条件を表示用ラベルに使う。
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
  // キーはテーマ、値はそのテーマでの回答数と正解数。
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
  // 日付を重複排除して降順に並べ、今日から途切れない日数だけを数える。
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
