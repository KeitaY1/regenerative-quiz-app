import type {
  ConfirmationTestAttempt,
  ConfirmationTestOverview,
  ConfirmationTestResult,
  ConfirmationTestStartResponse,
} from '@/types/confirmationTest'
import { apiRequest } from './apiClient'

export const confirmationTestApi = {
  getOverview: (): Promise<ConfirmationTestOverview> => apiRequest('confirmation-test-overview'),

  startAttempt: (): Promise<ConfirmationTestStartResponse> =>
    apiRequest('confirmation-test-attempt', { method: 'POST' }),

  getAttempt: (attemptId: string): Promise<ConfirmationTestAttempt> =>
    apiRequest(`confirmation-test-attempt?attemptId=${encodeURIComponent(attemptId)}`),

  saveAnswer: (input: {
    attemptId: string
    confirmationTestQuestionId: string
    selectedAnswerIndex: number
  }): Promise<{ selectedAnswerIndex: number; savedAt: string; answeredCount: number }> =>
    apiRequest('confirmation-test-answer', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),

  submit: (attemptId: string): Promise<ConfirmationTestResult> =>
    apiRequest('confirmation-test-submit', {
      method: 'POST',
      body: JSON.stringify({ attemptId }),
    }),

  getResult: (attemptId: string): Promise<ConfirmationTestResult> =>
    apiRequest(`confirmation-test-result?attemptId=${encodeURIComponent(attemptId)}`),
}
