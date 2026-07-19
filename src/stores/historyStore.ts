import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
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

export const useHistoryStore = defineStore('history', () => {
  const histories = ref<History[]>([])

  const weeklyAnswerCount = ref(0)

  const isLoading = ref(false)

  const isLoaded = ref(false)

  const errorMessage = ref('')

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
  ): Promise<History | undefined> => {
    const userId = getCurrentUserId()

    if (!userId) {
      clear()
      return undefined
    }

    if (loadedForUserId.value !== userId) {
      await reload(true)
    }

    const existing = getHistoryById(historyId)

    if (existing) {
      return existing
    }

    try {
      const history = await historyApi.getById(historyId)

      histories.value = sortHistoriesByNewest(
        upsertHistory(histories.value, history),
      )

      return history
    } catch (error) {
      console.error('[historyStore] 学習履歴詳細の取得に失敗しました。', error)

      return undefined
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
