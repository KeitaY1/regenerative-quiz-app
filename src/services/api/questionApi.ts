/* 問題カタログのversionと現在公開中の問題一覧を取得するAPI層。 */
import { apiRequest } from './apiClient'
import type { PersistedQuestion, QuestionCatalog } from '@/types/persistence'

export const questionApi = {
  // RepositoryはversionをIndexedDBと比較し、全問題の再取得が必要か判断する。
  getCatalog(): Promise<QuestionCatalog> {
    return apiRequest<QuestionCatalog>('question-catalog')
  },

  list(): Promise<PersistedQuestion[]> {
    return apiRequest<PersistedQuestion[]>('questions')
  },
}
