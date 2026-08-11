import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldMountQuizResumeModal } from '../src/components/layout/navigation'
import { ROUTES, buildConfirmationTestAttemptPath } from '../src/router/routes'

test('/quizでは通常クイズの復元モーダルをマウント可能にする', () => {
  assert.equal(shouldMountQuizResumeModal(ROUTES.QUIZ), true)
})

test('/quiz/explanationでは通常クイズの復元モーダルをマウント可能にする', () => {
  assert.equal(shouldMountQuizResumeModal(ROUTES.EXPLANATION), true)
})

test('確認テスト受験routeでは通常クイズの復元モーダルをマウントしない', () => {
  const attemptPath = buildConfirmationTestAttemptPath('attempt-id')

  assert.equal(shouldMountQuizResumeModal(attemptPath), false)
})
