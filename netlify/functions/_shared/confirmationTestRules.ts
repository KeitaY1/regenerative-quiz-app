export type MutableAttemptFailureCode = 'NOT_FOUND' | 'ALREADY_SUBMITTED' | 'WEEK_EXPIRED'

export const getMutableAttemptFailureCode = (
  attempt: {
    status: 'in_progress' | 'submitted' | 'expired'
    confirmationTestWeek: { endsAt: Date }
  } | null,
  now: Date,
): MutableAttemptFailureCode | null => {
  if (!attempt) return 'NOT_FOUND'
  if (attempt.status === 'submitted') return 'ALREADY_SUBMITTED'
  if (attempt.status === 'expired' || attempt.confirmationTestWeek.endsAt <= now) {
    return 'WEEK_EXPIRED'
  }
  return null
}

export const evaluateConfirmationTestAnswers = (input: {
  questions: ReadonlyArray<{
    id: string
    order: number
    correctAnswerIndex: number
  }>
  answers: ReadonlyArray<{
    confirmationTestQuestionId: string
    selectedAnswerIndex: number
  }>
}) => {
  const answersByQuestionId = new Map(
    input.answers.map((answer) => [answer.confirmationTestQuestionId, answer.selectedAnswerIndex]),
  )
  const unansweredOrders: number[] = []
  let correctCount = 0

  for (const question of input.questions) {
    const selectedAnswerIndex = answersByQuestionId.get(question.id)
    if (selectedAnswerIndex === undefined) {
      unansweredOrders.push(question.order)
    } else if (selectedAnswerIndex === question.correctAnswerIndex) {
      correctCount += 1
    }
  }

  return { unansweredOrders, correctCount }
}
