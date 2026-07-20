import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { ApiError, ApiNetworkError } from '@/services/api/apiClient'
import { historyApi } from '@/services/api/historyApi'
import {
  createHistoryFromSession,
  getLearningStreakDays,
  getPreviousWeeklyAnswerCount,
  getRecentHistoryItems,
  getWeakThemes,
  sortHistoriesByNewest,
  upsertHistory,
} from '@/services/history/historyService'
import { createSaveHistoryRequest } from '@/types/persistence'
import type { History } from '@/types/history'
import type { QuizSession, QuizSummary } from '@/types/quiz'
import { useAuthStore } from '@/stores/authStore'

let loadPromise: Promise<void> | null = null

export type HistoryDetailLoadResult =
  | {
      status: 'loaded'
      history: History
    }
  | {
      status: 'unauthenticated' | 'not-found'
    }
  | {
      status: 'failed'
      reason:
        | 'invalid-request'
        | 'unauthorized'
        | 'network'
        | 'server'
        | 'unknown'
    }

export const useHistoryStore = defineStore('history', () => {
  const histories = ref<History[]>([])

  const weeklyAnswerCount = ref(0)

  const isLoading = ref(false)

  const isLoaded = ref(false)

  const errorMessage = ref('')

  const detailErrorMessage = ref('')

  const loadedForUserId = ref<string | null>(null)

  const getCurrentUserId = (): string | null => {
    const authStore = useAuthStore()

    return authStore.user?.id ?? null
  }

  const clear = (): void => {
    histories.value = []
    weeklyAnswerCount.value = 0
    isLoaded.value = false
    loadedForUserId.value = null
    errorMessage.value = ''
    detailErrorMessage.value = ''
  }

  const reload = async (force = false): Promise<void> => {
    const userId = getCurrentUserId()

    if (!userId) {
      clear()
      return
    }

    if (!force && isLoaded.value && loadedForUserId.value === userId) {
      return
    }

    if (loadPromise) {
      await loadPromise
      return
    }

    isLoading.value = true
    errorMessage.value = ''

    loadPromise = (async () => {
      try {
        const [remoteHistories, weeklyResult] = await Promise.all([
          historyApi.list(),
          historyApi.getWeeklyAnswerCount(),
        ])

        if (getCurrentUserId() !== userId) {
          return
        }

        histories.value = sortHistoriesByNewest(remoteHistories)

        weeklyAnswerCount.value = weeklyResult.count

        loadedForUserId.value = userId

        isLoaded.value = true
      } catch (error) {
        console.error('[historyStore] 学習履歴の取得に失敗しました。', error)

        errorMessage.value =
          error instanceof Error
            ? error.message
            : '学習履歴を取得できませんでした。'

        throw error
      } finally {
        isLoading.value = false

        loadPromise = null
      }
    })()

    await loadPromise
  }

  const ensureLoaded = async (): Promise<void> => {
    await reload(false)
  }

  const addSessionHistory = async (
    session: QuizSession,
    summary: QuizSummary,
  ): Promise<void> => {
    const previous = histories.value

    const optimisticHistory = createHistoryFromSession(session, summary)

    histories.value = sortHistoriesByNewest(
      upsertHistory(histories.value, optimisticHistory),
    )

    try {
      const savedHistory = await historyApi.save(
        createSaveHistoryRequest(session),
      )

      histories.value = sortHistoriesByNewest(
        upsertHistory(histories.value, savedHistory),
      )

      const weeklyResult = await historyApi.getWeeklyAnswerCount()

      weeklyAnswerCount.value = weeklyResult.count

      isLoaded.value = true
      loadedForUserId.value = getCurrentUserId()
    } catch (error) {
      histories.value = previous

      console.error('[historyStore] 学習結果の保存に失敗しました。', error)

      throw error
    }
  }

  const getHistoryById = (historyId: string): History | undefined => {
    return histories.value.find((history) => history.id === historyId)
  }

  const loadHistoryById = async (
    historyId: string,
  ): Promise<HistoryDetailLoadResult> => {
    const userId = getCurrentUserId()

    if (!userId) {
      clear()
      return {
        status: 'unauthenticated',
      }
    }

    if (loadedForUserId.value && loadedForUserId.value !== userId) {
      clear()
    }

    detailErrorMessage.value = ''

    const cachedHistory =
      loadedForUserId.value === userId
        ? getHistoryById(historyId)
        : undefined

    if (cachedHistory) {
      return {
        status: 'loaded',
        history: cachedHistory,
      }
    }

    try {
      const history = await historyApi.getById(historyId)

      // 取得中にユーザーが切り替わった場合、別ユーザーのStoreへ結果を混在させない。
      if (getCurrentUserId() !== userId) {
        return {
          status: 'unauthenticated',
        }
      }

      histories.value = sortHistoriesByNewest(
        upsertHistory(histories.value, history),
      )
      loadedForUserId.value = userId

      return {
        status: 'loaded',
        history,
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return {
          status: 'not-found',
        }
      }

      if (error instanceof ApiError && error.status === 400) {
        detailErrorMessage.value = '履歴IDが不正です。'

        return {
          status: 'failed',
          reason: 'invalid-request',
        }
      }

      if (error instanceof ApiError && error.status === 401) {
        detailErrorMessage.value = '認証情報を確認できませんでした。再度ログインしてください。'

        return {
          status: 'failed',
          reason: 'unauthorized',
        }
      }

      if (error instanceof ApiNetworkError) {
        detailErrorMessage.value = error.message

        return {
          status: 'failed',
          reason: 'network',
        }
      }

      if (error instanceof ApiError && error.status >= 500) {
        detailErrorMessage.value =
          'サーバー処理中にエラーが発生しました。時間をおいて再度お試しください。'

        return {
          status: 'failed',
          reason: 'server',
        }
      }

      console.error(
        '[historyStore] 学習履歴詳細の取得中に予期しないエラーが発生しました。',
        {
          name: error instanceof Error ? error.name : typeof error,
        },
      )

      detailErrorMessage.value = '学習履歴を取得できませんでした。'

      return {
        status: 'failed',
        reason: 'unknown',
      }
    }
  }

  const recentHistories = computed(() => {
    return getRecentHistoryItems(histories.value, 5)
  })

  const previousWeeklyAnswerCount = computed(() => {
    return getPreviousWeeklyAnswerCount(histories.value)
  })

  const weeklyAnswerDelta = computed(() => {
    return weeklyAnswerCount.value - previousWeeklyAnswerCount.value
  })

  const weakThemes = computed(() => {
    return getWeakThemes(histories.value, 3)
  })

  const learningStreakDays = computed(() => {
    return getLearningStreakDays(histories.value)
  })

  void ensureLoaded().catch(() => {
    // StoreのerrorMessageへ保存します。
  })

  return {
    histories,
    weeklyAnswerCount,
    isLoading,
    isLoaded,
    errorMessage,
    detailErrorMessage,
    recentHistories,
    previousWeeklyAnswerCount,
    weeklyAnswerDelta,
    weakThemes,
    learningStreakDays,
    addSessionHistory,
    getHistoryById,
    loadHistoryById,
    reload,
    ensureLoaded,
    clear,
  }
})
