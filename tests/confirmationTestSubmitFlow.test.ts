import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CONFIRMATION_TEST_ANSWER_SYNC_ERROR_MESSAGE,
  executeConfirmationTestSubmit,
  synchronizeConfirmationTestAnswers,
  type ConfirmationTestAnswerSyncSnapshot,
} from '../src/stores/confirmationTestSubmitFlow'
import type { ApiError } from '../src/services/api/apiClient'
import type { ConfirmationTestSaveStatus } from '../src/types/confirmationTest'

const questions = [{ id: 'question-1' }, { id: 'question-2' }, { id: 'question-3' }]

const createApiError = (code: 'WEEK_EXPIRED' | 'ALREADY_SUBMITTED', message: string): ApiError => {
  return Object.assign(new Error(message), {
    name: 'ApiError',
    status: 409,
    code,
  })
}

const synchronizeWithRetryFailure = (retryError: unknown): Promise<boolean> => {
  return synchronizeConfirmationTestAnswers({
    getSnapshot: () => ({
      questionCount: 1,
      questions: questions.slice(0, 1),
      selectedAnswers: { 'question-1': 2 },
      persistedAnswers: {},
      saveStatuses: { 'question-1': 'error' },
      pendingQuestionIds: new Set(),
    }),
    waitForPendingSaves: async () => undefined,
    retryAnswer: async () => {
      throw retryError
    },
  })
}

test('retry中のWEEK_EXPIREDは元のApiErrorをそのまま伝播する', async () => {
  const weekExpiredError = createApiError(
    'WEEK_EXPIRED',
    'この確認テストの受験期間は終了しました。',
  )

  await assert.rejects(
    synchronizeWithRetryFailure(weekExpiredError),
    (error: unknown) => error === weekExpiredError,
  )
})

test('retry中のALREADY_SUBMITTEDは元のApiErrorをそのまま伝播する', async () => {
  const alreadySubmittedError = createApiError(
    'ALREADY_SUBMITTED',
    'この確認テストは提出済みです。',
  )

  await assert.rejects(
    synchronizeWithRetryFailure(alreadySubmittedError),
    (error: unknown) => error === alreadySubmittedError,
  )
})

test('pending saveを待ってfailed/unsynced回答をretryし、同期後だけ正式submitする', async () => {
  const selectedAnswers: Record<string, number> = {
    'question-1': 0,
    'question-2': 1,
    'question-3': 2,
  }
  const persistedAnswers: Record<string, number> = {
    'question-1': 0,
    'question-3': 1,
  }
  const saveStatuses: Record<string, ConfirmationTestSaveStatus> = {
    'question-1': 'saving',
    'question-2': 'error',
    'question-3': 'saved',
  }
  const pendingQuestionIds = new Set(['question-1'])
  const events: string[] = []

  const getSnapshot = (): ConfirmationTestAnswerSyncSnapshot => ({
    questionCount: questions.length,
    questions,
    selectedAnswers,
    persistedAnswers,
    saveStatuses,
    pendingQuestionIds,
  })
  const synchronizeAnswers = () =>
    synchronizeConfirmationTestAnswers({
      getSnapshot,
      waitForPendingSaves: async () => {
        events.push('wait')
        if (pendingQuestionIds.delete('question-1')) saveStatuses['question-1'] = 'saved'
      },
      retryAnswer: async (questionId) => {
        events.push(`retry:${questionId}`)
        persistedAnswers[questionId] = selectedAnswers[questionId]
        saveStatuses[questionId] = 'saved'
      },
    })

  const submittedResult = await executeConfirmationTestSubmit({
    synchronizeAnswers,
    submitAttempt: async () => {
      events.push('submit')
      return { attemptId: 'attempt-1' }
    },
    onStart: () => events.push('start'),
    onSuccess: () => events.push('success'),
    onError: () => events.push('error'),
  })

  assert.deepEqual(submittedResult, { attemptId: 'attempt-1' })
  assert.deepEqual(events, [
    'start',
    'wait',
    'retry:question-2',
    'retry:question-3',
    'wait',
    'submit',
    'success',
  ])
})

test('retry失敗時はsubmitせずerrorを表示し、再操作時にもう一度retryできる', async () => {
  const selectedAnswers: Record<string, number> = { 'question-1': 2 }
  const persistedAnswers: Record<string, number> = {}
  const saveStatuses: Record<string, ConfirmationTestSaveStatus> = { 'question-1': 'error' }
  let shouldRetrySucceed = false
  let retryCount = 0
  let submitCount = 0
  let synchronizationResult: boolean | null = null
  let submitStatus: 'idle' | 'loading' | 'success' | 'error' = 'idle'
  let errorMessage = ''

  const getSnapshot = (): ConfirmationTestAnswerSyncSnapshot => ({
    questionCount: 1,
    questions: questions.slice(0, 1),
    selectedAnswers,
    persistedAnswers,
    saveStatuses,
    pendingQuestionIds: new Set(),
  })
  const performSubmit = () =>
    executeConfirmationTestSubmit({
      synchronizeAnswers: async () => {
        synchronizationResult = await synchronizeConfirmationTestAnswers({
          getSnapshot,
          waitForPendingSaves: async () => undefined,
          retryAnswer: async (questionId) => {
            retryCount += 1
            if (!shouldRetrySucceed) throw new Error('network failure')
            persistedAnswers[questionId] = selectedAnswers[questionId]
            saveStatuses[questionId] = 'saved'
          },
        })
        return synchronizationResult
      },
      submitAttempt: async () => {
        submitCount += 1
        return { attemptId: 'attempt-1' }
      },
      onStart: () => {
        submitStatus = 'loading'
        errorMessage = ''
      },
      onSuccess: () => {
        submitStatus = 'success'
      },
      onError: (error) => {
        submitStatus = 'error'
        errorMessage = error instanceof Error ? error.message : '処理に失敗しました。'
      },
    })

  await assert.rejects(performSubmit(), new Error(CONFIRMATION_TEST_ANSWER_SYNC_ERROR_MESSAGE))
  assert.equal(retryCount, 1)
  assert.equal(submitCount, 0)
  assert.equal(synchronizationResult, false)
  assert.equal(submitStatus, 'error')
  assert.equal(errorMessage, CONFIRMATION_TEST_ANSWER_SYNC_ERROR_MESSAGE)

  shouldRetrySucceed = true
  await assert.doesNotReject(performSubmit())
  assert.equal(retryCount, 2)
  assert.equal(submitCount, 1)
  assert.equal(submitStatus, 'success')
  assert.equal(errorMessage, '')
})
