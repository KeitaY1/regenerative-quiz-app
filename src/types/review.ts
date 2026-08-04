import type { Question, QuestionCategory } from '@/types/question'

/**
 * 既存の復習スケジュール機能で使用する型です。
 *
 * 今回の復習機能画面では直接使用しませんが、
 * 既存処理との互換性を維持するため残しています。
 */
export type MasteryLevel = 0 | 1 | 2 | 3

export type ReviewStatus = 'weak' | 'reviewing' | 'learned'

export type ReviewItem = {
  questionId: number
  category: QuestionCategory
  masteryLevel: MasteryLevel
  status: ReviewStatus
  wrongCount: number
  correctCount: number
  correctStreak: number
  lastAnsweredAt: string
  createdAt: string
  updatedAt: string
}

export type ReviewAnswerInput = {
  questionId: number
  category: QuestionCategory
  isCorrect: boolean
  answeredAt: string
}

/**
 * 復習機能画面で表示するタブです。
 */
export type ReviewQueueTab = 'today' | 'weak'

/**
 * 学習履歴から集計した、問題ごとの復習情報です。
 *
 * 問題文やカテゴリなどはQuestionから取得するため、
 * ここでは回答履歴に由来する情報だけを持ちます。
 */
export type ReviewQuestionStat = {
  questionId: number

  /**
   * 直近の不正解日時です。
   */
  latestIncorrectAt: string

  /**
   * 苦手判定に使用した直近の回答数です。
   */
  recentAnswerCount: number

  /**
   * 苦手判定に使用した直近回答内の不正解数です。
   */
  recentWrongCount: number
}

/**
 * 復習機能画面で実際に表示するデータです。
 */
export type ReviewQueueDisplayItem = ReviewQuestionStat & {
  question: Question
}
