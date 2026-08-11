import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const attemptViewSource = readFileSync(
  new URL('../src/views/confirmation-test/ConfirmationTestAttemptView.vue', import.meta.url),
  'utf8',
)
const storeSource = readFileSync(
  new URL('../src/stores/confirmationTestStore.ts', import.meta.url),
  'utf8',
)

test('回答選択をAPI完了前に反映し、save状態では「次の問題」をブロックしない', () => {
  const optimisticUpdateIndex = storeSource.indexOf(
    'selectedAnswers.value[questionId] = selectedAnswerIndex',
  )
  const saveApiIndex = storeSource.indexOf('confirmationTestApi.saveAnswer')
  const nextButtonStart = attemptViewSource.indexOf(
    'v-if="currentIndex < attempt.questions.length - 1"',
  )
  const nextButtonEnd = attemptViewSource.indexOf('>次の問題</AppButton', nextButtonStart)
  const nextButtonSource = attemptViewSource.slice(nextButtonStart, nextButtonEnd)

  assert.ok(optimisticUpdateIndex >= 0)
  assert.ok(saveApiIndex > optimisticUpdateIndex)
  assert.ok(nextButtonStart >= 0 && nextButtonEnd > nextButtonStart)
  assert.match(nextButtonSource, /store\.selectedAnswers\[currentQuestion\.id\] == null/)
  assert.doesNotMatch(nextButtonSource, /persistedAnswers|saveStatuses|currentSaveStatus|canSubmit/)
})

test('回答一覧・戻る操作・提出Modalを復活させず、中断操作でトップへ戻る', () => {
  assert.doesNotMatch(attemptViewSource, /AppModal|isSubmitModalOpen|回答一覧|前の問題/)
  assert.doesNotMatch(attemptViewSource, /moveTo\(currentIndex - 1\)/)
  assert.match(attemptViewSource, /@click="handleSubmit"/)
  assert.match(attemptViewSource, /@click="router\.push\(ROUTES\.CONFIRMATION_TEST\)"/)
  assert.match(attemptViewSource, />\s*中断する\s*<\/AppButton>/)
})
