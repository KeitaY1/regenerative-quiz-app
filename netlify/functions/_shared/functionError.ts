// Function内で想定済みの失敗を識別し、公開メッセージの決定は共通エラーハンドラーへ委ねる。
export type FunctionErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_REQUEST'
  | 'NOT_FOUND'
  | 'QUESTION_NOT_FOUND'
  | 'ALREADY_SUBMITTED'
  | 'WEEK_EXPIRED'
  | 'INCOMPLETE'
  | 'CONFIRMATION_TEST_UNAVAILABLE'

export class FunctionError extends Error {
  constructor(
    readonly code: FunctionErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code)
    this.name = 'FunctionError'
  }
}
