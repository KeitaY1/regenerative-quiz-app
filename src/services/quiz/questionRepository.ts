/*
 * 問題APIとIndexedDBキャッシュのどちらを採用するか決めるRepository。
 * カタログversionが一致する場合はキャッシュを使い、通信失敗時にも既存問題をフォールバックする。
 */
import { questionApi } from '@/services/api/questionApi'
import { questionCacheService } from './questionCacheService'
import type { PersistedQuestion } from '@/types/persistence'

export const questionRepository = {
  async loadAll(isAuthenticated: boolean): Promise<PersistedQuestion[]> {
    // versionと問題一覧は同じIndexedDBから並行取得し、後続の更新要否判定に使う。
    let cachedVersion: string | null = null
    let cachedQuestions: PersistedQuestion[] = []

    try {
      ;[cachedVersion, cachedQuestions] = await Promise.all([
        questionCacheService.getCatalogVersion(),
        questionCacheService.getQuestions(),
      ])
    } catch (error) {
      // IndexedDBが無効な環境でも、サーバーAPIだけで問題取得を続行する。
      console.warn(
        '[questionRepository] IndexedDBを利用できないため、問題キャッシュを使用しません。',
        error,
      )
    }

    try {
      const catalog = await questionApi.getCatalog(isAuthenticated)

      // version一致かつ実データがある場合だけ、全件APIを省略する。
      if (cachedVersion === catalog.version && cachedQuestions.length > 0) {
        return cachedQuestions
      }

      const questions = await questionApi.list(isAuthenticated)

      try {
        // キャッシュ保存失敗は問題表示の失敗にせず、取得済みのサーバーデータを返す。
        await questionCacheService.replaceQuestions(questions, catalog.version)
      } catch (error) {
        console.warn(
          '[questionRepository] 問題データを取得しましたが、IndexedDBへ保存できませんでした。',
          error,
        )
      }

      return questions
    } catch (error) {
      // カタログまたは問題APIが失敗しても、既存キャッシュがあればオフライン表示を継続する。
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
