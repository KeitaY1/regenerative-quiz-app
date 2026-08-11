import type { ApiError } from '@/services/api/apiClient'
import type { ConfirmationTestSaveStatus } from '@/types/confirmationTest'

export const CONFIRMATION_TEST_ANSWER_SYNC_ERROR_MESSAGE =
  '一部の回答を保存できませんでした。通信環境を確認して、もう一度お試しください。'

export type ConfirmationTestAnswerSyncSnapshot = {
  questionCount: number
  questions: readonly { id: string }[]
  selectedAnswers: Readonly<Record<string, number | undefined>>
  persistedAnswers: Readonly<Record<string, number | undefined>>
  saveStatuses: Readonly<Record<string, ConfirmationTestSaveStatus | undefined>>
  pendingQuestionIds: ReadonlySet<string>
}

const isTerminalConfirmationTestApiError = (error: unknown): error is ApiError => {
  return (
    error instanceof Error &&
    error.name === 'ApiError' &&
    'status' in error &&
    typeof error.status === 'number' &&
    'code' in error &&
    (error.code === 'WEEK_EXPIRED' || error.code === 'ALREADY_SUBMITTED')
  )
}

export const getUnsyncedConfirmationTestQuestionIds = (
  snapshot: ConfirmationTestAnswerSyncSnapshot,
): string[] => {
  return snapshot.questions.flatMap((question) => {
    const selectedAnswerIndex = snapshot.selectedAnswers[question.id]
    if (typeof selectedAnswerIndex !== 'number') return []

    return snapshot.saveStatuses[question.id] === 'error' ||
      snapshot.persistedAnswers[question.id] !== selectedAnswerIndex
      ? [question.id]
      : []
  })
}

export const areConfirmationTestAnswersReadyToSubmit = (
  snapshot: ConfirmationTestAnswerSyncSnapshot,
): boolean => {
  return (
    snapshot.questions.length === snapshot.questionCount &&
    snapshot.pendingQuestionIds.size === 0 &&
    snapshot.questions.every((question) => {
      const selectedAnswerIndex = snapshot.selectedAnswers[question.id]
      return (
        typeof selectedAnswerIndex === 'number' &&
        snapshot.persistedAnswers[question.id] === selectedAnswerIndex &&
        snapshot.saveStatuses[question.id] === 'saved'
      )
    })
  )
}

export const synchronizeConfirmationTestAnswers = async (input: {
  getSnapshot: () => ConfirmationTestAnswerSyncSnapshot
  waitForPendingSaves: () => Promise<void>
  retryAnswer: (questionId: string) => Promise<void>
}): Promise<boolean> => {
  await input.waitForPendingSaves()

  const questionIdsToRetry = getUnsyncedConfirmationTestQuestionIds(input.getSnapshot())
  const retryResults = await Promise.allSettled(
    questionIdsToRetry.map((questionId) => input.retryAnswer(questionId)),
  )
  await input.waitForPendingSaves()

  const terminalRetryFailure = retryResults.find(
    (retryResult) =>
      retryResult.status === 'rejected' && isTerminalConfirmationTestApiError(retryResult.reason),
  )
  if (terminalRetryFailure?.status === 'rejected') throw terminalRetryFailure.reason

  return areConfirmationTestAnswersReadyToSubmit(input.getSnapshot())
}

export const executeConfirmationTestSubmit = async <T>(input: {
  synchronizeAnswers: () => Promise<boolean>
  submitAttempt: () => Promise<T>
  onStart: () => void
  onSuccess: (submittedResult: T) => void
  onError: (error: unknown) => void
}): Promise<T> => {
  input.onStart()

  try {
    if (!(await input.synchronizeAnswers())) {
      throw new Error(CONFIRMATION_TEST_ANSWER_SYNC_ERROR_MESSAGE)
    }

    const submittedResult = await input.submitAttempt()
    input.onSuccess(submittedResult)
    return submittedResult
  } catch (error) {
    input.onError(error)
    throw error
  }
}
