/*
 * 学習セッション・API履歴を、一覧・詳細・集計画面で使う表示データへ変換するService。
 * 回答時点のスナップショット解決やフィルターをViewから分離し、副作用を持たずに処理する。
 */
import { CATEGORY_LABELS } from '@/constants/quiz'
import type {
  History,
  HistoryAnswer,
  RecentHistoryListItem,
  WeakCategory,
} from '@/types/history'
import type { Question, QuestionCategory } from '@/types/question'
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

export type HistoryCategoryFilter = QuestionCategory | 'all'

export type HistoryFilterCondition = {
  period: HistoryPeriodFilter
  category: HistoryCategoryFilter
}

// 履歴詳細が「回答当時」と「表示不能」を明示的に分岐するための結果型。
export type HistoryQuestionResolution =
  | {
      source: 'snapshot'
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
    categories: summary.categories,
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
 * 保存済みスナップショットだけを利用し、別revisionの現在問題へ置き換えない。
 */
export const resolveHistoryQuestion = (
  answer: HistoryAnswer,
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

  return {
    source: 'unavailable',
    question: null,
  }
}

// 表示可能なQuestionだけを抽出し、履歴一覧のカテゴリフィルターに利用する。
export const getQuestionsForHistory = (
  history: History,
): Question[] => {
  return history.answers.flatMap((answer) => {
    const { question } = resolveHistoryQuestion(answer)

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

/** 期間・カテゴリを順に適用し、表示順を完了日時の降順へ統一する。 */
export const filterHistories = (
  histories: History[],
  condition: HistoryFilterCondition,
  baseDate = new Date(),
): History[] => {
  // 期間はローカル日付の開始・終了を含む範囲として判定する。
  return sortHistoriesByNewest(
    histories.filter((history) => {
      if (!matchesPeriod(history, condition.period, baseDate)) {
        return false
      }

      const questions = getQuestionsForHistory(history)

      return (
        condition.category === 'all'
        || questions.some((question) => question.category === condition.category)
      )
    }),
  )
}

export const getTotalAnswerCount = (histories: History[]): number => {
  return histories.reduce((total, history) => total + history.questionCount, 0)
}

// スナップショットを表示できない場合も、保存済みセッション条件からカテゴリ名を示す。
export const getHistoryCategoryLabel = (
  history: History,
): string => {
  const categories = [
    ...new Set(
      getQuestionsForHistory(history).map(
        (question) => question.category,
      ),
    ),
  ]

  if (categories.length === 0) {
    if (history.categories.length === 1) {
      return CATEGORY_LABELS[history.categories[0]]
    }

    return '全カテゴリ'
  }

  if (categories.length === 1) {
    return CATEGORY_LABELS[categories[0]]
  }

  return '全カテゴリ'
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
        categoryLabel:
          history.categories.length === 1
            ? CATEGORY_LABELS[history.categories[0]]
            : '全カテゴリ',
        questionCount: history.questionCount,
        correctRate: history.correctRate,
        resultLabel,
      }
    })
}

export const getWeakCategories = (
  histories: History[],
  minAnswers = 3,
): WeakCategory[] => {
  // キーはカテゴリ、値はそのカテゴリでの回答数と正解数。
  const map = new Map<
    QuestionCategory,
    {
      answerCount: number
      correctCount: number
    }
  >()

  histories.forEach((history) => {
    history.answers.forEach((answer) => {
      const category =
        answer.question?.category ??
        (history.categories.length === 1 ? history.categories[0] : null)

      if (!category) {
        return
      }

      const current = map.get(category) ?? {
        answerCount: 0,
        correctCount: 0,
      }

      current.answerCount += 1

      if (answer.isCorrect) {
        current.correctCount += 1
      }

      map.set(category, current)
    })
  })

  return [...map.entries()]
    .map(([category, value]) => ({
      category,
      label: CATEGORY_LABELS[category],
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
