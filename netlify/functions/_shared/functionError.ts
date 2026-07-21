// Function内で想定済みの失敗を識別し、公開メッセージの決定は共通エラーハンドラーへ委ねる。
export type FunctionErrorCode =
  'UNAUTHORIZED' | 'INVALID_REQUEST' | 'NOT_FOUND' | 'QUESTION_NOT_FOUND'

export class FunctionError extends Error {
  constructor(readonly code: FunctionErrorCode) {
    super(code)
    this.name = 'FunctionError'
  }
}
