/* 問題カタログのversionと現在公開中の問題一覧を取得するAPI層。 */
import { apiRequest, publicApiRequest } from './apiClient'
import type { PersistedQuestion, QuestionCatalog } from '@/types/persistence'

export const questionApi = {
  // RepositoryはversionをIndexedDBと比較し、全問題の再取得が必要か判断する。
  getCatalog(isAuthenticated: boolean): Promise<QuestionCatalog> {
    return isAuthenticated
      ? apiRequest<QuestionCatalog>('question-catalog')
      : publicApiRequest<QuestionCatalog>('public-question-catalog')
  },

  list(isAuthenticated: boolean): Promise<PersistedQuestion[]> {
    return isAuthenticated
      ? apiRequest<PersistedQuestion[]>('questions')
      : publicApiRequest<PersistedQuestion[]>('public-questions')
  },
}
