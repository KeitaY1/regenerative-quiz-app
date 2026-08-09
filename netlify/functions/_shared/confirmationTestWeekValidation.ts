import {
  CONFIRMATION_TEST_QUESTION_COUNT,
  CONFIRMATION_TEST_SAMPLING_VERSION,
  isConfirmationTestCategory,
  type ConfirmationTestCategory,
} from './confirmationTestSampling'
import { parseConfirmationTestQuestionSnapshot } from './confirmationTestSnapshot'
import { FunctionError } from './functionError'
import { isUuid } from './validation'

export type ConfirmationTestWeekValidationInput = {
  questionCount: number
  samplingVersion: number
  activeCategories?: readonly ConfirmationTestCategory[]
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
    week.samplingVersion !== CONFIRMATION_TEST_SAMPLING_VERSION ||
    week.questions.length !== CONFIRMATION_TEST_QUESTION_COUNT
  ) {
    return false
  }

  const activeCategories = week.activeCategories
  if (
    activeCategories &&
    (activeCategories.length === 0 ||
      new Set(activeCategories).size !== activeCategories.length ||
      activeCategories.some((category) => !isConfirmationTestCategory(category)))
  ) {
    return false
  }
  const activeCategorySet = activeCategories ? new Set(activeCategories) : null

  const orders = new Set<number>()
  const questionIds = new Set<number>()
  const revisionIds = new Set<string>()
  const includedCategories = new Set<ConfirmationTestCategory>()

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
      (activeCategorySet !== null && !activeCategorySet.has(snapshot.category)) ||
      orders.has(question.order) ||
      questionIds.has(snapshot.id) ||
      revisionIds.has(question.questionRevisionId)
    ) {
      return false
    }

    orders.add(question.order)
    questionIds.add(snapshot.id)
    revisionIds.add(question.questionRevisionId)
    includedCategories.add(snapshot.category)
  }

  return (
    Array.from({ length: CONFIRMATION_TEST_QUESTION_COUNT }, (_, index) => index + 1).every(
      (order) => orders.has(order),
    ) &&
    (activeCategories === undefined ||
      activeCategories.every((category) => includedCategories.has(category)))
  )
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
