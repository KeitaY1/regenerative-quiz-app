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
  getWeakCategories,
  sortHistoriesByNewest,
  upsertHistory,
} from '@/services/history/historyService'
import { createSaveHistoryRequest } from '@/types/persistence'
import type { History } from '@/types/history'
import type { QuizSession, QuizSummary } from '@/types/quiz'
import { useAuthStore } from '@/stores/authStore'
import { measureAsync } from '@/utils/performance'

export type AsyncOperationStatus = 'idle' | 'loading' | 'success' | 'error'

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

  // 未取得を0件として表示しないよう、確定前はnullと明示的な状態で表す。
  const weeklyAnswerCount = ref<number | null>(null)

  const weeklyAnswerCountStatus = ref<AsyncOperationStatus>('idle')

  const weeklyAnswerCountErrorMessage = ref('')

  const isLoading = ref(false)

  const isLoaded = ref(false)

  const errorMessage = ref('')

  // 詳細取得失敗は一覧全体のerrorMessageと分け、詳細画面だけに表示する。
  const detailErrorMessage = ref('')

  // Store内の履歴がどの認証ユーザーから取得されたかを示す。
  const loadedForUserId = ref<string | null>(null)

  const weeklyAnswerCountLoadedForUserId = ref<string | null>(null)

  const historySaveStatus = ref<AsyncOperationStatus>('idle')

  const historySaveSessionId = ref<string | null>(null)

  const historySaveUserId = ref<string | null>(null)

  const historySaveErrorMessage = ref('')

  let historyLoadRequest: {
    userId: string
    promise: Promise<void>
  } | null = null

  let weeklyAnswerCountLoadRequest: {
    userId: string
    isRevalidation: boolean
    promise: Promise<void>
  } | null = null

  let historySaveRequest: {
    userId: string
    sessionId: string
    promise: Promise<boolean>
  } | null = null

  const getCurrentUserId = (): string | null => {
    const authStore = useAuthStore()

    return authStore.user?.id ?? null
  }

  const clear = (): void => {
    histories.value = []
    weeklyAnswerCount.value = null
    weeklyAnswerCountStatus.value = 'idle'
    weeklyAnswerCountErrorMessage.value = ''
    isLoaded.value = false
    loadedForUserId.value = null
    weeklyAnswerCountLoadedForUserId.value = null
    errorMessage.value = ''
    detailErrorMessage.value = ''
    historySaveStatus.value = 'idle'
    historySaveSessionId.value = null
    historySaveUserId.value = null
    historySaveErrorMessage.value = ''
  }

  /** 履歴一覧だけを取得し、週間カード表示のための不要な全件取得を発生させない。 */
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

    if (historyLoadRequest?.userId === userId) {
      await historyLoadRequest.promise
      return
    }

    isLoading.value = true
    errorMessage.value = ''

    const request = {
      userId,
      promise: (async () => {
        try {
          const remoteHistories = await historyApi.list()

          if (getCurrentUserId() !== userId) {
            // 取得中に認証ユーザーが変わった結果は、現在のStoreへ混在させない。
            return
          }

          // 一覧取得中に結果保存が完了しても、新しいセッションを古い一覧レスポンスで消さない。
          histories.value = sortHistoriesByNewest(
            remoteHistories.reduce(
              (mergedHistories, remoteHistory) =>
                upsertHistory(mergedHistories, remoteHistory),
              histories.value,
            ),
          )

          loadedForUserId.value = userId

          isLoaded.value = true
        } catch (error) {
          if (getCurrentUserId() === userId) {
            console.error('[historyStore] 学習履歴の取得に失敗しました。', error)

            errorMessage.value =
              error instanceof Error
                ? error.message
                : '学習履歴を取得できませんでした。'
          }

          throw error
        }
      })(),
    }

    historyLoadRequest = request

    try {
      await request.promise
    } finally {
      if (historyLoadRequest === request) {
        historyLoadRequest = null
        isLoading.value = false
      }
    }
  }

  const ensureLoaded = async (): Promise<void> => {
    await reload(false)
  }

  /** 週間件数だけを取得し、同一ユーザーの進行中リクエストと成功済み値を再利用する。 */
  const reloadWeeklyAnswerCount = async (force = false): Promise<void> => {
    const userId = getCurrentUserId()

    if (!userId) {
      clear()
      return
    }

    const hasCachedCount =
      weeklyAnswerCountStatus.value === 'success'
      && weeklyAnswerCount.value !== null
      && weeklyAnswerCountLoadedForUserId.value === userId

    if (!force && hasCachedCount) {
      return
    }

    const activeWeeklyRequest = weeklyAnswerCountLoadRequest

    if (activeWeeklyRequest?.userId === userId) {
      await activeWeeklyRequest.promise

      if (force && !activeWeeklyRequest.isRevalidation) {
        // 保存と初回取得が重なった場合は、保存成立後の件数をもう一度確認する。
        await reloadWeeklyAnswerCount(true)
      }

      return
    }

    // 有効な件数がある再検証では値を残し、画面遷移ごとのスケルトン再表示を避ける。
    if (!hasCachedCount) {
      weeklyAnswerCount.value = null
      weeklyAnswerCountStatus.value = 'loading'
    }
    weeklyAnswerCountErrorMessage.value = ''

    const request = {
      userId,
      isRevalidation: force,
      promise: measureAsync('weekly-answer-count.load', async () => {
        try {
          const weeklyResult = await historyApi.getWeeklyAnswerCount()

          if (getCurrentUserId() !== userId) {
            return
          }

          weeklyAnswerCount.value = weeklyResult.count
          weeklyAnswerCountLoadedForUserId.value = userId
          weeklyAnswerCountStatus.value = 'success'
        } catch (error) {
          if (getCurrentUserId() === userId && !hasCachedCount) {
            weeklyAnswerCount.value = null
            weeklyAnswerCountStatus.value = 'error'
            weeklyAnswerCountErrorMessage.value = '取得できませんでした'
          }

          throw error
        }
      }),
    }

    weeklyAnswerCountLoadRequest = request

    try {
      await request.promise
    } finally {
      if (weeklyAnswerCountLoadRequest === request) {
        weeklyAnswerCountLoadRequest = null
      }
    }
  }

  const ensureWeeklyAnswerCountLoaded = async (): Promise<void> => {
    await reloadWeeklyAnswerCount(false)
  }

  /**
   * 完了したクイズを即座に一覧へ反映し、Netlify Functionへ永続化する。
   * 保存Promiseと結果をStoreへ保持し、結果画面を離れた後や再マウント時も二重送信しない。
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

    if (
      historySaveStatus.value === 'success'
      && historySaveSessionId.value === session.id
      && historySaveUserId.value === userId
    ) {
      return true
    }

    if (
      historySaveRequest?.userId === userId
      && historySaveRequest.sessionId === session.id
    ) {
      // ResultViewの再マウントや再試行が重なっても、同じ保存完了を待つ。
      return historySaveRequest.promise
    }

    const previous = histories.value
    const previousHistoryForSession = previous.find(
      (history) => history.sessionId === session.id,
    )

    // 結果画面を待たせず履歴へ反映するための、回答中Questionを含む仮履歴。
    const optimisticHistory = createHistoryFromSession(session, summary)

    histories.value = sortHistoriesByNewest(
      upsertHistory(histories.value, optimisticHistory),
    )

    historySaveStatus.value = 'loading'
    historySaveSessionId.value = session.id
    historySaveUserId.value = userId
    historySaveErrorMessage.value = ''

    const request = {
      userId,
      sessionId: session.id,
      promise: measureAsync('history-save.total', async () => {
        try {
          const savedHistory = await historyApi.save(
            createSaveHistoryRequest(session),
          )

          if (getCurrentUserId() !== userId) {
            // ログアウト後に完了したレスポンスで、前ユーザーの履歴を復元しない。
            return false
          }

          histories.value = sortHistoriesByNewest(
            upsertHistory(histories.value, savedHistory),
          )
          loadedForUserId.value = userId

          if (
            historySaveSessionId.value === session.id
            && historySaveUserId.value === userId
          ) {
            historySaveStatus.value = 'success'
          }

          // 週間件数の再検証は保存成立の条件ではないため、結果画面の操作を待たせない。
          void reloadWeeklyAnswerCount(true).catch(() => {
            // 初回取得失敗だけは週間カード自身の状態で案内する。
          })

          return true
        } catch (error) {
          if (getCurrentUserId() === userId) {
            // このセッションの仮履歴だけを戻し、並行して追加された別履歴は維持する。
            const historiesWithoutFailedSession = histories.value.filter(
              (history) => history.sessionId !== session.id,
            )
            histories.value = previousHistoryForSession
              ? sortHistoriesByNewest(
                  upsertHistory(
                    historiesWithoutFailedSession,
                    previousHistoryForSession,
                  ),
                )
              : historiesWithoutFailedSession

            if (
              historySaveSessionId.value === session.id
              && historySaveUserId.value === userId
            ) {
              historySaveStatus.value = 'error'
              historySaveErrorMessage.value =
                error instanceof Error
                  ? error.message
                  : '学習結果を保存できませんでした。'
            }

            console.error('[historyStore] 学習結果の保存に失敗しました。', error)
          }

          throw error
        }
      }),
    }

    historySaveRequest = request

    try {
      return await request.promise
    } finally {
      if (historySaveRequest === request) {
        historySaveRequest = null
      }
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
    return (weeklyAnswerCount.value ?? 0) - previousWeeklyAnswerCount.value
  })

  const weakCategories = computed(() => {
    return getWeakCategories(histories.value, 3)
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

  return {
    histories,
    weeklyAnswerCount,
    weeklyAnswerCountStatus,
    weeklyAnswerCountErrorMessage,
    isLoading,
    isLoaded,
    errorMessage,
    detailErrorMessage,
    recentHistories,
    previousWeeklyAnswerCount,
    weeklyAnswerDelta,
    weakCategories,
    learningStreakDays,
    historySaveStatus,
    historySaveSessionId,
    historySaveErrorMessage,
    addSessionHistory,
    getHistoryById,
    loadHistoryById,
    reload,
    ensureLoaded,
    reloadWeeklyAnswerCount,
    ensureWeeklyAnswerCountLoaded,
    clear,
  }
})
