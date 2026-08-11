import assert from 'node:assert/strict'
import test from 'node:test'
import {
  evaluateConfirmationTestAnswers,
  getMutableAttemptFailureCode,
} from '../netlify/functions/_shared/confirmationTestRules'

test('他ユーザー相当の未取得Attempt・submitted・expiredを更新可能として扱わない', () => {
  const now = new Date('2026-08-09T12:00:00.000Z')

  assert.equal(getMutableAttemptFailureCode(null, now), 'NOT_FOUND')
  assert.equal(
    getMutableAttemptFailureCode(
      {
        status: 'submitted',
        confirmationTestWeek: { endsAt: new Date('2026-08-10T00:00:00.000Z') },
      },
      now,
    ),
    'ALREADY_SUBMITTED',
  )
  assert.equal(
    getMutableAttemptFailureCode(
      {
        status: 'expired',
        confirmationTestWeek: { endsAt: new Date('2026-08-10T00:00:00.000Z') },
      },
      now,
    ),
    'WEEK_EXPIRED',
  )
  assert.equal(
    getMutableAttemptFailureCode(
      {
        status: 'in_progress',
        confirmationTestWeek: { endsAt: now },
      },
      now,
    ),
    'WEEK_EXPIRED',
  )
  assert.equal(
    getMutableAttemptFailureCode(
      {
        status: 'in_progress',
        confirmationTestWeek: { endsAt: new Date('2026-08-10T00:00:00.000Z') },
      },
      now,
    ),
    null,
  )
})

test('未回答orderを返し、固定されたsnapshot由来の正解indexで採点する', () => {
  const result = evaluateConfirmationTestAnswers({
    questions: [
      { id: 'week-question-1', order: 1, correctAnswerIndex: 2 },
      { id: 'week-question-2', order: 2, correctAnswerIndex: 0 },
      { id: 'week-question-3', order: 3, correctAnswerIndex: 1 },
    ],
    answers: [
      { confirmationTestQuestionId: 'week-question-1', selectedAnswerIndex: 2 },
      { confirmationTestQuestionId: 'week-question-2', selectedAnswerIndex: 1 },
    ],
  })

  assert.deepEqual(result.unansweredOrders, [3])
  assert.equal(result.correctCount, 1)
})
