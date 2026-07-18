import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createHistoryFromSession,
  getLearningStreakDays,
  getPreviousWeeklyAnswerCount,
  getRecentHistoryItems,
  getWeakThemes,
  getWeeklyAnswerCount,
  loadHistories,
  saveHistories,
  sortHistoriesByNewest,
  upsertHistory,
} from '@/services/history/historyService'
import type { History } from '@/types/history'
import type { QuizSession, QuizSummary } from '@/types/quiz'

export const useHistoryStore = defineStore('history', () => {
  const histories = ref<History[]>(sortHistoriesByNewest(loadHistories()))

  const persist = (): void => {
    saveHistories(histories.value)
  }

  const addSessionHistory = (session: QuizSession, summary: QuizSummary): void => {
    const history = createHistoryFromSession(session, summary)

    histories.value = sortHistoriesByNewest(upsertHistory(histories.value, history))

    persist()
  }

  const getHistoryById = (historyId: string): History | undefined => {
    return histories.value.find((history) => history.id === historyId)
  }

  const reload = (): void => {
    histories.value = sortHistoriesByNewest(loadHistories())
  }

  const recentHistories = computed(() => getRecentHistoryItems(histories.value, 5))

  const weeklyAnswerCount = computed(() => getWeeklyAnswerCount(histories.value))

  const previousWeeklyAnswerCount = computed(() => getPreviousWeeklyAnswerCount(histories.value))

  const weeklyAnswerDelta = computed(
    () => weeklyAnswerCount.value - previousWeeklyAnswerCount.value,
  )

  const weakThemes = computed(() => getWeakThemes(histories.value, 3))

  const learningStreakDays = computed(() => getLearningStreakDays(histories.value))

  return {
    histories,
    recentHistories,
    weeklyAnswerCount,
    previousWeeklyAnswerCount,
    weeklyAnswerDelta,
    weakThemes,
    learningStreakDays,
    addSessionHistory,
    getHistoryById,
    reload,
  }
})
