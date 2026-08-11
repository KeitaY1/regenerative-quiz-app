import { ref } from 'vue'
import { defineStore } from 'pinia'
import { learningHistoryApi } from '@/services/api/learningHistoryApi'
import type { LearningHistoryItem } from '@/types/learningHistory'

export const useLearningHistoryStore = defineStore('learning-history', () => {
  const items = ref<LearningHistoryItem[]>([])
  const isLoading = ref(false)
  const errorMessage = ref('')

  const reload = async (): Promise<void> => {
    isLoading.value = true
    errorMessage.value = ''
    // 認証ユーザーが切り替わった場合に前利用者の一覧を一時表示しない。
    items.value = []
    try {
      items.value = await learningHistoryApi.list()
    } catch (error) {
      errorMessage.value =
        error instanceof Error ? error.message : '学習履歴を取得できませんでした。'
      throw error
    } finally {
      isLoading.value = false
    }
  }

  return { items, isLoading, errorMessage, reload }
})
