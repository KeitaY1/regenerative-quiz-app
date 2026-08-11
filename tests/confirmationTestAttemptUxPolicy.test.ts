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

  const nextButtonStart = attemptViewSource.indexOf('v-if="nextUnansweredIndex >= 0"')
  const nextButtonEnd = attemptViewSource.indexOf('</AppButton>', nextButtonStart)

  assert.ok(optimisticUpdateIndex >= 0)
  assert.ok(saveApiIndex > optimisticUpdateIndex)
  assert.ok(nextButtonStart >= 0)
  assert.ok(nextButtonEnd > nextButtonStart)

  const nextButtonSource = attemptViewSource.slice(nextButtonStart, nextButtonEnd)

  assert.match(nextButtonSource, /store\.selectedAnswers\[currentQuestion\.id\] == null/)
  assert.match(nextButtonSource, /@click="handleNext"/)
  assert.doesNotMatch(nextButtonSource, /persistedAnswers|saveStatuses|currentSaveStatus|canSubmit/)
})

test('回答一覧・戻る操作・提出Modalを復活させず、中断操作でトップへ戻る', () => {
  assert.doesNotMatch(attemptViewSource, /AppModal|isSubmitModalOpen|回答一覧|前の問題/)
  assert.doesNotMatch(attemptViewSource, /moveTo\(currentIndex - 1\)/)
  assert.match(attemptViewSource, /@click="handleSubmit"/)
  assert.match(attemptViewSource, /@click="router\.push\(ROUTES\.CONFIRMATION_TEST\)"/)
  assert.match(attemptViewSource, />\s*中断する\s*<\/AppButton>/)
})

test('途中に保存穴がある場合は保存済み問題を飛ばして次の未保存問題へ進む', () => {
  const nextUnansweredStart = attemptViewSource.indexOf(
    'const nextUnansweredIndex = computed(() => {',
  )
  const mountedStart = attemptViewSource.indexOf('onMounted(async () => {', nextUnansweredStart)

  assert.ok(nextUnansweredStart >= 0)
  assert.ok(mountedStart > nextUnansweredStart)

  const nextUnansweredSource = attemptViewSource.slice(nextUnansweredStart, mountedStart)

  // 現在位置より後ろだけを探索対象にする。
  assert.match(nextUnansweredSource, /index > currentIndex\.value/)

  // 保存済み回答ではなく、未保存の問題だけを次の遷移先にする。
  assert.match(nextUnansweredSource, /store\.persistedAnswers\[question\.id\] === undefined/)

  assert.match(nextUnansweredSource, /questions\.findIndex/)

  const handleNextStart = attemptViewSource.indexOf('const handleNext =', mountedStart)
  const scriptEnd = attemptViewSource.indexOf('</script>', handleNextStart)

  assert.ok(handleNextStart > mountedStart)
  assert.ok(scriptEnd > handleNextStart)

  const handleNextSource = attemptViewSource.slice(handleNextStart, scriptEnd)

  // 次の未保存問題がなければ遷移しない。
  assert.match(handleNextSource, /if \(nextUnansweredIndex\.value < 0\) return/)

  // 単純にcurrentIndex + 1へ進まず、
  // 算出済みの「次の未保存問題」へ移動する。
  assert.match(handleNextSource, /moveTo\(nextUnansweredIndex\.value\)/)
  assert.doesNotMatch(
    handleNextSource,
    /moveTo\(currentIndex\.value \+ 1\)|moveTo\(currentIndex \+ 1\)/,
  )

  const mountedEnd = handleNextStart
  const mountedSource = attemptViewSource.slice(mountedStart, mountedEnd)

  // 再開時は現在位置より後ろという制限を付けず、
  // 全問題から最初の未保存問題を探す。
  assert.match(mountedSource, /const firstUnansweredIndex = questions\.findIndex/)
  assert.match(mountedSource, /store\.persistedAnswers\[question\.id\] === undefined/)
  assert.match(
    mountedSource,
    /currentIndex\.value = firstUnansweredIndex >= 0 \? firstUnansweredIndex : questions\.length - 1/,
  )

  const nextButtonStart = attemptViewSource.indexOf('v-if="nextUnansweredIndex >= 0"')
  const nextButtonEnd = attemptViewSource.indexOf('</AppButton>', nextButtonStart)

  assert.ok(nextButtonStart >= 0)
  assert.ok(nextButtonEnd > nextButtonStart)

  const nextButtonSource = attemptViewSource.slice(nextButtonStart, nextButtonEnd)

  assert.match(nextButtonSource, /@click="handleNext"/)

  // 旧実装のように配列上の単純な次問題へ進む処理へ
  // 戻っていないことも固定する。
  assert.doesNotMatch(attemptViewSource, /@click="moveTo\(currentIndex \+ 1\)"/)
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
