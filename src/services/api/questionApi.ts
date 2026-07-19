import { apiRequest } from './apiClient'
import type { PersistedQuestion, QuestionCatalog } from '@/types/persistence'

export const questionApi = {
  getCatalog(): Promise<QuestionCatalog> {
    return apiRequest<QuestionCatalog>('question-catalog')
  },

  list(): Promise<PersistedQuestion[]> {
    return apiRequest<PersistedQuestion[]>('questions')
  },
}
