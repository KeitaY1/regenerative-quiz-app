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

test('期限切れ時は警告を表示して受験操作をロックし、中断操作だけは維持する', () => {
  const classifyErrorStart = storeSource.indexOf('const classifyError =')
  const loadOverviewStart = storeSource.indexOf('const loadOverview =', classifyErrorStart)

  assert.ok(classifyErrorStart >= 0)
  assert.ok(loadOverviewStart > classifyErrorStart)

  const classifyErrorSource = storeSource.slice(classifyErrorStart, loadOverviewStart)

  assert.match(classifyErrorSource, /error\.code === 'WEEK_EXPIRED'/)
  assert.match(classifyErrorSource, /isExpired\.value = true/)

  const interactionLockStart = attemptViewSource.indexOf('const isInteractionLocked = computed(')
  const navigationLockStart = attemptViewSource.indexOf(
    'const isNavigationLocked = computed(',
    interactionLockStart,
  )

  assert.ok(interactionLockStart >= 0)
  assert.ok(navigationLockStart > interactionLockStart)

  const interactionLockSource = attemptViewSource.slice(interactionLockStart, navigationLockStart)

  assert.match(interactionLockSource, /store\.isExpired/)

  const moveToStart = attemptViewSource.indexOf('const moveTo =', navigationLockStart)

  assert.ok(moveToStart > navigationLockStart)

  const navigationLockSource = attemptViewSource.slice(navigationLockStart, moveToStart)

  assert.doesNotMatch(navigationLockSource, /store\.isExpired/)

  const expiredConditionIndex = attemptViewSource.indexOf('v-if="store.isExpired"')
  const expiredAlertStart = attemptViewSource.lastIndexOf('<AppAlert', expiredConditionIndex)
  const expiredAlertEnd = attemptViewSource.indexOf('</AppAlert>', expiredConditionIndex)

  assert.ok(expiredConditionIndex >= 0)
  assert.ok(expiredAlertStart >= 0)
  assert.ok(expiredAlertEnd > expiredConditionIndex)

  const expiredAlertSource = attemptViewSource.slice(expiredAlertStart, expiredAlertEnd)

  assert.match(expiredAlertSource, /tone="warning"/)
  assert.match(expiredAlertSource, /この確認テストの受験期間は終了しました。/)
  assert.match(expiredAlertSource, /「中断する」から確認テストトップへ戻ってください。/)

  assert.match(
    attemptViewSource,
    /v-else-if="store\.errorMessage && store\.submitStatus === 'error'"/,
  )

  assert.match(attemptViewSource, /:readonly="isInteractionLocked"/)
  assert.match(attemptViewSource, /if \(!attempt\.value \|\| isInteractionLocked\.value\) return/)
  assert.match(attemptViewSource, /if \(!question \|\| isInteractionLocked\.value\) return/)
  assert.match(attemptViewSource, /if \(isInteractionLocked\.value\) return/)

  const lockedAnswerActionPattern =
    /:disabled="isInteractionLocked \|\| store\.selectedAnswers\[currentQuestion\.id\] == null"/g

  assert.equal(attemptViewSource.match(lockedAnswerActionPattern)?.length, 2)

  // 警告文にも「中断する」が含まれるため、
  // 最後に出現する文字列を実際の中断ボタンとして検証する。
  const interruptLabelIndex = attemptViewSource.lastIndexOf('中断する')
  const interruptButtonStart = attemptViewSource.lastIndexOf('<AppButton', interruptLabelIndex)
  const interruptButtonEnd = attemptViewSource.indexOf('</AppButton>', interruptLabelIndex)

  assert.ok(interruptLabelIndex >= 0)
  assert.ok(interruptButtonStart >= 0)
  assert.ok(interruptButtonEnd > interruptLabelIndex)

  const interruptButtonSource = attemptViewSource.slice(interruptButtonStart, interruptButtonEnd)

  assert.match(interruptButtonSource, /:disabled="isNavigationLocked"/)
  assert.doesNotMatch(interruptButtonSource, /:disabled="isInteractionLocked"/)
})
