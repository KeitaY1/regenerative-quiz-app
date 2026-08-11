import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { ApiError } from '@/services/api/apiClient'
import { confirmationTestApi } from '@/services/api/confirmationTestApi'
import {
  executeConfirmationTestSubmit,
  synchronizeConfirmationTestAnswers,
} from '@/stores/confirmationTestSubmitFlow'
import type {
  ConfirmationTestAttempt,
  ConfirmationTestOperationStatus,
  ConfirmationTestOverview,
  ConfirmationTestResult,
  ConfirmationTestSaveStatus,
  ConfirmationTestStartResponse,
} from '@/types/confirmationTest'

export const useConfirmationTestStore = defineStore('confirmation-test', () => {
  const overview = ref<ConfirmationTestOverview | null>(null)
  const currentAttempt = ref<ConfirmationTestAttempt | null>(null)
  const result = ref<ConfirmationTestResult | null>(null)
  const overviewStatus = ref<ConfirmationTestOperationStatus>('idle')
  const attemptStatus = ref<ConfirmationTestOperationStatus>('idle')
  const submitStatus = ref<ConfirmationTestOperationStatus>('idle')
  const resultStatus = ref<ConfirmationTestOperationStatus>('idle')
  const errorMessage = ref('')
  const isExpired = ref(false)
  const selectedAnswers = ref<Record<string, number>>({})
  const persistedAnswers = ref<Record<string, number>>({})
  const saveStatuses = ref<Record<string, ConfirmationTestSaveStatus>>({})
  const saveErrors = ref<Record<string, string>>({})

  const pendingSaves = new Map<string, Promise<void>>()
  const answerVersions = new Map<string, number>()
  let submitRequest: Promise<ConfirmationTestResult> | null = null

  const persistedAnsweredCount = computed(() => Object.keys(persistedAnswers.value).length)
  const hasPendingOrFailedSaves = computed(() => {
    return (
      currentAttempt.value?.questions.some((question) => {
        return (
          saveStatuses.value[question.id] === 'saving' ||
          saveStatuses.value[question.id] === 'error' ||
          selectedAnswers.value[question.id] !== persistedAnswers.value[question.id]
        )
      }) ?? false
    )
  })
  const canSubmit = computed(() => {
    return (
      currentAttempt.value !== null &&
      persistedAnsweredCount.value === currentAttempt.value.questionCount &&
      !hasPendingOrFailedSaves.value &&
      submitStatus.value !== 'loading'
    )
  })

  const classifyError = (error: unknown): string => {
    if (error instanceof ApiError && error.code === 'WEEK_EXPIRED') isExpired.value = true
    return error instanceof Error ? error.message : '処理に失敗しました。'
  }

  const loadOverview = async (): Promise<void> => {
    overviewStatus.value = 'loading'
    errorMessage.value = ''
    try {
      overview.value = await confirmationTestApi.getOverview()
      overviewStatus.value = 'success'
    } catch (error) {
      overviewStatus.value = 'error'
      errorMessage.value = classifyError(error)
      throw error
    }
  }

  const restoreAttempt = (attempt: ConfirmationTestAttempt): void => {
    currentAttempt.value = attempt
    const saved = Object.fromEntries(
      attempt.questions.flatMap((question) =>
        question.selectedAnswerIndex === null ? [] : [[question.id, question.selectedAnswerIndex]],
      ),
    )
    selectedAnswers.value = { ...saved }
    persistedAnswers.value = { ...saved }
    saveStatuses.value = Object.fromEntries(Object.keys(saved).map((id) => [id, 'saved']))
    saveErrors.value = {}
    pendingSaves.clear()
    answerVersions.clear()
    isExpired.value = false
  }

  const startAttempt = async (): Promise<ConfirmationTestStartResponse> => {
    attemptStatus.value = 'loading'
    errorMessage.value = ''
    try {
      const response = await confirmationTestApi.startAttempt()
      if (response.status === 'in_progress') restoreAttempt(response)
      attemptStatus.value = 'success'
      return response
    } catch (error) {
      attemptStatus.value = 'error'
      errorMessage.value = classifyError(error)
      throw error
    }
  }

  const loadAttempt = async (attemptId: string): Promise<void> => {
    attemptStatus.value = 'loading'
    errorMessage.value = ''
    try {
      restoreAttempt(await confirmationTestApi.getAttempt(attemptId))
      attemptStatus.value = 'success'
    } catch (error) {
      attemptStatus.value = 'error'
      errorMessage.value = classifyError(error)
      throw error
    }
  }

  const saveAnswer = (questionId: string, selectedAnswerIndex: number): Promise<void> => {
    const attempt = currentAttempt.value
    if (!attempt) return Promise.reject(new Error('確認テストを読み込めませんでした。'))

    selectedAnswers.value[questionId] = selectedAnswerIndex
    saveStatuses.value[questionId] = 'saving'
    saveErrors.value[questionId] = ''
    const version = (answerVersions.get(questionId) ?? 0) + 1
    answerVersions.set(questionId, version)
    const previousSave = pendingSaves.get(questionId) ?? Promise.resolve()

    const request = previousSave
      .catch(() => undefined)
      .then(async () => {
        const latestSelection = selectedAnswers.value[questionId]
        const response = await confirmationTestApi.saveAnswer({
          attemptId: attempt.attemptId,
          confirmationTestQuestionId: questionId,
          selectedAnswerIndex: latestSelection,
        })
        persistedAnswers.value[questionId] = response.selectedAnswerIndex

        if (answerVersions.get(questionId) === version) {
          saveStatuses.value[questionId] = 'saved'
        }
      })
      .catch((error: unknown) => {
        if (answerVersions.get(questionId) === version) {
          saveStatuses.value[questionId] = 'error'
          saveErrors.value[questionId] = classifyError(error)
        }
        throw error
      })
      .finally(() => {
        if (pendingSaves.get(questionId) === request) pendingSaves.delete(questionId)
      })

    pendingSaves.set(questionId, request)
    return request
  }

  const retryAnswer = (questionId: string): Promise<void> => {
    const selectedAnswerIndex = selectedAnswers.value[questionId]
    return typeof selectedAnswerIndex === 'number'
      ? saveAnswer(questionId, selectedAnswerIndex)
      : Promise.resolve()
  }

  const waitForPendingSaves = async (): Promise<void> => {
    await Promise.allSettled([...pendingSaves.values()])
  }

  const submit = (): Promise<ConfirmationTestResult> => {
    if (submitRequest) return submitRequest

    const request = executeConfirmationTestSubmit({
      onStart: () => {
        submitStatus.value = 'loading'
        errorMessage.value = ''
      },
      synchronizeAnswers: async () => {
        const attempt = currentAttempt.value
        if (!attempt) throw new Error('確認テストを読み込めませんでした。')

        return synchronizeConfirmationTestAnswers({
          getSnapshot: () => ({
            questionCount: attempt.questionCount,
            questions: attempt.questions,
            selectedAnswers: selectedAnswers.value,
            persistedAnswers: persistedAnswers.value,
            saveStatuses: saveStatuses.value,
            pendingQuestionIds: new Set(pendingSaves.keys()),
          }),
          waitForPendingSaves,
          retryAnswer,
        })
      },
      submitAttempt: async () => {
        const attempt = currentAttempt.value
        if (!attempt) throw new Error('確認テストを読み込めませんでした。')
        return confirmationTestApi.submit(attempt.attemptId)
      },
      onSuccess: (submittedResult) => {
        result.value = submittedResult
        submitStatus.value = 'success'
      },
      onError: (error) => {
        submitStatus.value = 'error'
        errorMessage.value = classifyError(error)
      },
    })

    submitRequest = request
    request.then(
      () => {
        if (submitRequest === request) submitRequest = null
      },
      () => {
        if (submitRequest === request) submitRequest = null
      },
    )
    return request
  }

  const loadResult = async (attemptId: string): Promise<void> => {
    resultStatus.value = 'loading'
    errorMessage.value = ''
    try {
      result.value = await confirmationTestApi.getResult(attemptId)
      resultStatus.value = 'success'
    } catch (error) {
      resultStatus.value = 'error'
      errorMessage.value = classifyError(error)
      throw error
    }
  }

  return {
    overview,
    currentAttempt,
    result,
    overviewStatus,
    attemptStatus,
    submitStatus,
    resultStatus,
    errorMessage,
    isExpired,
    selectedAnswers,
    persistedAnswers,
    saveStatuses,
    saveErrors,
    persistedAnsweredCount,
    hasPendingOrFailedSaves,
    canSubmit,
    loadOverview,
    startAttempt,
    loadAttempt,
    saveAnswer,
    retryAnswer,
    submit,
    loadResult,
  }
})
