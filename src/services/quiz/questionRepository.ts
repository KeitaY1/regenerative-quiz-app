import { questionApi } from '@/services/api/questionApi'
import { questionCacheService } from './questionCacheService'
import type { PersistedQuestion } from '@/types/persistence'

export const questionRepository = {
  async loadAll(): Promise<PersistedQuestion[]> {
    let cachedVersion: string | null = null
    let cachedQuestions: PersistedQuestion[] = []

    try {
      ;[cachedVersion, cachedQuestions] = await Promise.all([
        questionCacheService.getCatalogVersion(),
        questionCacheService.getQuestions(),
      ])
    } catch (error) {
      console.warn(
        '[questionRepository] IndexedDBを利用できないため、問題キャッシュを使用しません。',
        error,
      )
    }

    try {
      const catalog = await questionApi.getCatalog()

      if (cachedVersion === catalog.version && cachedQuestions.length > 0) {
        return cachedQuestions
      }

      const questions = await questionApi.list()

      try {
        await questionCacheService.replaceQuestions(questions, catalog.version)
      } catch (error) {
        console.warn(
          '[questionRepository] 問題データを取得しましたが、IndexedDBへ保存できませんでした。',
          error,
        )
      }

      return questions
    } catch (error) {
      if (cachedQuestions.length > 0) {
        console.warn(
          '[questionRepository] サーバーから問題を取得できないため、キャッシュを使用します。',
          error,
        )

        return cachedQuestions
      }

      throw error
    }
  },
}
