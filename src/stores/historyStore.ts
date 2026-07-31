/*
 * 学習履歴一覧・詳細・週間回答数を共有し、保存と読込の画面状態を管理するStore。
 * APIモデルの集計はhistoryServiceへ委譲し、Routerガードには詳細取得結果を分類して返す。
 */
import { computed, ref, watch } from 'vue'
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

// 一覧と週間回答数を複数画面から要求されても、同じ読込Promiseへ合流させる。
let loadPromise: Promise<void> | null = null

// Routerが404・未認証・一時障害を同じ「履歴なし」と扱わないための結果型。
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

  // 詳細取得失敗は一覧全体のerrorMessageと分け、詳細画面だけに表示する。
  const detailErrorMessage = ref('')

  // Store内の履歴がどの認証ユーザーから取得されたかを示す。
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

  /** 履歴一覧と週間回答数を並行取得し、同じユーザーのStoreへまとめて反映する。 */
  const reload = async (force = false): Promise<void> => {
    const userId = getCurrentUserId()

    if (!userId) {
      clear()
      return
    }

    if (!force && isLoaded.value && loadedForUserId.value === userId) {
      // 同一ユーザーについて取得済みなら、各カード・画面からの再要求を省略する。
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
          // 取得中に認証ユーザーが変わった結果は、現在のStoreへ混在させない。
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

  /**
   * 完了したクイズを即座に一覧へ反映し、Netlify Functionへ永続化する。
   * 保存成功後はサーバーのスナップショット付き履歴と週間回答数で置き換える。
   */
  const addSessionHistory = async (
    session: QuizSession,
    summary: QuizSummary,
  ): Promise<boolean> => {
    const userId = getCurrentUserId()

    // ゲストとして開始したセッションを、途中のログイン後に
    // 誤ってアカウント履歴へ保存しないよう、開始時の所有状態を基準にする。
    if (
      !userId ||
      session.owner.type !== 'authenticated' ||
      session.owner.userId !== userId
    ) {
      return false
    }

    const previous = histories.value

    // 結果画面を待たせず履歴へ反映するための、回答中Questionを含む仮履歴。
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
      loadedForUserId.value = userId
      return true
    } catch (error) {
      // 保存に失敗した仮履歴を残さず、操作前の一覧へ戻す。
      histories.value = previous

      console.error('[historyStore] 学習結果の保存に失敗しました。', error)

      throw error
    }
  }

  const getHistoryById = (historyId: string): History | undefined => {
    return histories.value.find((history) => history.id === historyId)
  }

  /**
   * 履歴詳細をStoreまたは詳細APIから解決する。
   * 404、認証、通信、サーバー障害を分類し、RouterとViewが別々に扱える形で返す。
   */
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

    // 一覧画面などで取得済みなら詳細APIを重ねて呼ばない。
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
      // 存在しない履歴と所有者不一致は、サーバー仕様どおり同じnot-foundとして扱う。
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
        // HTTP応答のない通信障害は404へ変換せず、再試行可能な画面エラーにする。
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

  // ダッシュボード表示用の値は、履歴配列からcomputedで一貫して再集計する。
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

  watch(getCurrentUserId, (userId, previousUserId) => {
    if (userId !== previousUserId) {
      // ログアウト・ユーザー切替の瞬間に、前ユーザーの件数や履歴を画面へ残さない。
      clear()
    }
  })

  if (getCurrentUserId()) {
    void ensureLoaded().catch(() => {
      // StoreのerrorMessageへ保存します。
    })
  }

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
