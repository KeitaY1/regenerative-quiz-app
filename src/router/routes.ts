/*
 * 画面URLとルート名を、Router生成処理に依存しない形で共有する。
 * Viewやレイアウトから参照しても、Routerとの循環依存が発生しない。
 */
export const ROUTES = {
  HOME: '/',
  QUIZ_START: '/',
  QUIZ: '/quiz',
  EXPLANATION: '/quiz/explanation',
  RESULT: '/quiz/result',
  REVIEW_QUEUE: '/review',

  LEARNING_HISTORY: '/history',
  LEARNING_HISTORY_DETAIL: '/history/:historyId',

  /** 学習履歴一覧を参照する既存コードとの互換用。 */
  HISTORY: '/history',

  BOOKMARK: '/bookmark',

  LOGIN: '/login',
  SIGN_UP: '/signup',
  VERIFY_EMAIL: '/verify-email',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
} as const

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES]

export const ROUTE_NAMES = {
  HISTORY_DETAIL: 'history-detail',
} as const

export const buildHistoryDetailPath = (historyId: string): string => {
  // セッションIDをpath segmentとして安全に埋め込む。
  return `${ROUTES.LEARNING_HISTORY}/` + encodeURIComponent(historyId)
}
