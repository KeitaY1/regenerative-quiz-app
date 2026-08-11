import {
  CONFIRMATION_TEST_QUESTION_COUNT,
  isSupportedConfirmationTestSamplingVersion,
} from './confirmationTestSampling'
import { parseConfirmationTestQuestionSnapshot } from './confirmationTestSnapshot'
import { FunctionError } from './functionError'
import { isUuid } from './validation'

export type ConfirmationTestWeekValidationInput = {
  questionCount: number
  samplingVersion: number
  questions: ReadonlyArray<{
    order: number
    questionRevisionId: string
    questionSnapshot: unknown
  }>
}

export const isCompleteConfirmationTestWeek = (
  week: ConfirmationTestWeekValidationInput,
): boolean => {
  if (
    week.questionCount !== CONFIRMATION_TEST_QUESTION_COUNT ||
    !isSupportedConfirmationTestSamplingVersion(week.samplingVersion) ||
    week.questions.length !== CONFIRMATION_TEST_QUESTION_COUNT
  ) {
    return false
  }

  const orders = new Set<number>()
  const questionIds = new Set<number>()
  const revisionIds = new Set<string>()

  for (const question of week.questions) {
    let snapshot: ReturnType<typeof parseConfirmationTestQuestionSnapshot>
    try {
      snapshot = parseConfirmationTestQuestionSnapshot(question.questionSnapshot)
    } catch {
      return false
    }

    if (
      !Number.isInteger(question.order) ||
      question.order < 1 ||
      question.order > CONFIRMATION_TEST_QUESTION_COUNT ||
      !isUuid(question.questionRevisionId) ||
      question.questionRevisionId !== snapshot.revisionId ||
      orders.has(question.order) ||
      questionIds.has(snapshot.id) ||
      revisionIds.has(question.questionRevisionId)
    ) {
      return false
    }

    orders.add(question.order)
    questionIds.add(snapshot.id)
    revisionIds.add(question.questionRevisionId)
  }

  return Array.from(
    { length: CONFIRMATION_TEST_QUESTION_COUNT },
    (_, index) => index + 1,
  ).every((order) => orders.has(order))
}

export const assertCompleteConfirmationTestWeek = (
  week: ConfirmationTestWeekValidationInput,
): void => {
  if (!isCompleteConfirmationTestWeek(week)) {
    throw new FunctionError('CONFIRMATION_TEST_UNAVAILABLE')
  }
}

export const keepAttemptsWithCompleteConfirmationTestWeek = <
  T extends { confirmationTestWeek: ConfirmationTestWeekValidationInput },
>(
  attempts: readonly T[],
  onIncompleteWeek?: (attempt: T) => void,
): T[] => {
  return attempts.filter((attempt) => {
    if (isCompleteConfirmationTestWeek(attempt.confirmationTestWeek)) return true

    onIncompleteWeek?.(attempt)
    return false
  })
}
