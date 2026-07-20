export type FunctionErrorCode =
  'UNAUTHORIZED' | 'INVALID_REQUEST' | 'NOT_FOUND' | 'QUESTION_NOT_FOUND'

export class FunctionError extends Error {
  constructor(readonly code: FunctionErrorCode) {
    super(code)
    this.name = 'FunctionError'
  }
}
