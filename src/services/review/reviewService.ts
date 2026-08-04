/*
 * localStorage型の復習スケジュール更新と、学習履歴から復習候補を集計するService。
 * 画面は問題ID単位の統計を受け取り、現在カタログとの結合だけを行う。
 */
import { STORAGE_KEYS } from '@/constants/storageKeys'
import type { History, HistoryAnswer } from '@/types/history'
import {
  getNextMasteryLevel,
  getStatusByMasteryLevel,
} from '@/services/review/reviewScheduleService'
import type { ReviewAnswerInput, ReviewItem, ReviewQuestionStat } from '@/types/review'
import { getTodayDateOnly, isDueTodayOrEarlier, toDateOnly } from '@/utils/date'
import { readJsonStorage, writeJsonStorage } from '@/utils/storage'

/* ----------------------------------------------------------------
 * 既存の復習スケジュール関連処理
 * ---------------------------------------------------------------- */

export const loadReviewItems = (): ReviewItem[] => {
  // 旧分類を含む端末内データは、新しいカテゴリの習熟度として引き継がない。
  try {
    localStorage.removeItem(STORAGE_KEYS.LEGACY_REVIEW_ITEMS)
  } catch {
    // localStorageが無効でも復習画面本体は利用できるため、現在キーの読込へ進む。
  }

  return readJsonStorage<ReviewItem[]>(STORAGE_KEYS.REVIEW_ITEMS, [])
}

export const saveReviewItems = (items: ReviewItem[]): void => {
  writeJsonStorage(STORAGE_KEYS.REVIEW_ITEMS, items)
}

export const updateReviewItemByAnswer = (
  items: ReviewItem[],
  input: ReviewAnswerInput,
): ReviewItem[] => {
  const now = input.answeredAt
  const today = getTodayDateOnly()

  // 同じ問題の過去状態がなければ、初回不正解だけを復習対象として作成する。
  const existing = items.find((item) => item.questionId === input.questionId)

  if (!existing) {
    // 初回正解した問題は、従来の復習対象には追加しません。
    if (input.isCorrect) {
      return items
    }

    const newItem: ReviewItem = {
      questionId: input.questionId,
      category: input.category,
      masteryLevel: 0,
      status: 'weak',
      wrongCount: 1,
      correctCount: 0,
      correctStreak: 0,
      lastAnsweredAt: now,
      createdAt: now,
      updatedAt: now,
    }

    return [newItem, ...items]
  }

  // 習熟度、累積回数、連続正解数を同じ回答結果から一度に更新する。
  const nextMastery = getNextMasteryLevel(existing.masteryLevel, input.isCorrect)

  const updated: ReviewItem = {
    ...existing,
    masteryLevel: nextMastery,
    status: getStatusByMasteryLevel(nextMastery),
    wrongCount: input.isCorrect ? existing.wrongCount : existing.wrongCount + 1,
    correctCount: input.isCorrect ? existing.correctCount + 1 : existing.correctCount,
    correctStreak: input.isCorrect ? existing.correctStreak + 1 : 0,
    lastAnsweredAt: now,
    updatedAt: now,
  }

  return items.map((item) => {
    return item.questionId === input.questionId ? updated : item
  })
}

export const getActiveReviewItems = (items: ReviewItem[]): ReviewItem[] => {
  return items.filter((item) => item.status !== 'learned')
}

export const getWeakReviewCount = (items: ReviewItem[]): number => {
  return items.filter((item) => item.status === 'weak').length
}

/* ----------------------------------------------------------------
 * 新しい復習機能画面用の集計処理
 * ---------------------------------------------------------------- */

/**
 * すべての学習履歴に含まれる回答を、
 * 1つの配列へ展開します。
 */
const flattenHistoryAnswers = (histories: History[]): HistoryAnswer[] => {
  return histories.flatMap((history) => history.answers)
}

/**
 * 日時文字列を比較し、新しい回答を先頭にします。
 */
const sortAnswersByNewest = (answers: HistoryAnswer[]): HistoryAnswer[] => {
  return [...answers].sort((a, b) => {
    return new Date(b.answeredAt).getTime() - new Date(a.answeredAt).getTime()
  })
}

/**
 * 指定日時が、基準日と同じ日であるか判定します。
 *
 * ローカルタイム基準で判定することで、
 * 日本時間の深夜付近でも日付がずれにくくしています。
 */
const isSameLocalDate = (dateText: string, baseDate: Date): boolean => {
  const targetDate = new Date(dateText)

  if (Number.isNaN(targetDate.getTime())) {
    return false
  }

  return toDateOnly(targetDate) === toDateOnly(baseDate)
}

/**
 * 今日不正解だった問題を取得します。
 *
 * 同じ問題を今日複数回間違えた場合も、
 * 復習機能上では1件として表示します。
 */
export const getTodayMistakeStats = (
  histories: History[],
  baseDate = new Date(),
): ReviewQuestionStat[] => {
  const incorrectAnswers = sortAnswersByNewest(
    flattenHistoryAnswers(histories).filter((answer) => {
      return !answer.isCorrect && isSameLocalDate(answer.answeredAt, baseDate)
    }),
  )

  // キーは問題ID、値は今日の最新不正解から作った表示用統計。
  const resultMap = new Map<number, ReviewQuestionStat>()

  incorrectAnswers.forEach((answer) => {
    // 新しい順に処理しているため、
    // すでに登録されている場合は最新情報を残します。
    if (resultMap.has(answer.questionId)) {
      return
    }

    resultMap.set(answer.questionId, {
      questionId: answer.questionId,
      latestIncorrectAt: answer.answeredAt,
      recentAnswerCount: 1,
      recentWrongCount: 1,
    })
  })

  return [...resultMap.values()]
}

/**
 * 直近の回答で不正解が多い問題を取得します。
 *
 * デフォルトでは以下を苦手問題と判定します。
 *
 * ・その問題へ2回以上回答している
 * ・直近3回のうち2回以上不正解
 */
export const getWeakQuestionStats = (
  histories: History[],
  options?: {
    recentLimit?: number
    minimumAnswerCount?: number
    minimumWrongCount?: number
  },
): ReviewQuestionStat[] => {
  const recentLimit = options?.recentLimit ?? 3

  const minimumAnswerCount = options?.minimumAnswerCount ?? 2

  const minimumWrongCount = options?.minimumWrongCount ?? 2

  // キーは問題ID、値はその問題に対する全履歴の回答。
  const groupedAnswers = new Map<number, HistoryAnswer[]>()

  flattenHistoryAnswers(histories).forEach((answer) => {
    const current = groupedAnswers.get(answer.questionId) ?? []

    groupedAnswers.set(answer.questionId, [...current, answer])
  })

  const results: ReviewQuestionStat[] = []

  groupedAnswers.forEach((answers, questionId) => {
    // 判定対象を直近件数に限定し、古い回答が現在の苦手判定を支配しないようにする。
    const recentAnswers = sortAnswersByNewest(answers).slice(0, recentLimit)

    if (recentAnswers.length < minimumAnswerCount) {
      return
    }

    const incorrectAnswers = recentAnswers.filter((answer) => !answer.isCorrect)

    if (incorrectAnswers.length < minimumWrongCount) {
      return
    }

    results.push({
      questionId,
      latestIncorrectAt: incorrectAnswers[0].answeredAt,
      recentAnswerCount: recentAnswers.length,
      recentWrongCount: incorrectAnswers.length,
    })
  })

  return results.sort((a, b) => {
    // 不正解数が多い問題を先に表示します。
    if (a.recentWrongCount !== b.recentWrongCount) {
      return b.recentWrongCount - a.recentWrongCount
    }

    // 不正解数が同じ場合は、
    // 最近間違えた問題を先に表示します。
    return new Date(b.latestIncorrectAt).getTime() - new Date(a.latestIncorrectAt).getTime()
  })
}
