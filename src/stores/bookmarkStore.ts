import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { bookmarkApi } from '@/services/api/bookmarkApi'
import {
  addBookmarkItem,
  removeBookmarkItem,
  sortBookmarkItemsByNewest,
} from '@/services/bookmark/bookmarkService'
import type { BookmarkItem } from '@/types/bookmark'
import { useAuthStore } from '@/stores/authStore'

let loadPromise: Promise<void> | null = null

export const useBookmarkStore = defineStore('bookmark', () => {
  const items = ref<BookmarkItem[]>([])

  const isLoading = ref(false)

  const isLoaded = ref(false)

  const errorMessage = ref('')

  const loadedForUserId = ref<string | null>(null)

  const count = computed(() => items.value.length)

  const getCurrentUserId = (): string | null => {
    const authStore = useAuthStore()

    return authStore.user?.id ?? null
  }

  const isBookmarked = (questionId: number): boolean => {
    return items.value.some((item) => item.questionId === questionId)
  }

  const setItems = (nextItems: BookmarkItem[]): void => {
    items.value = sortBookmarkItemsByNewest(nextItems)
  }

  const clear = (): void => {
    setItems([])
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
        const remoteItems = await bookmarkApi.list()

        if (getCurrentUserId() !== userId) {
          return
        }

        setItems(remoteItems)

        loadedForUserId.value = userId

        isLoaded.value = true
      } catch (error) {
        console.error(
          '[bookmarkStore] ブックマークの取得に失敗しました。',
          error,
        )

        errorMessage.value =
          error instanceof Error
            ? error.message
            : 'ブックマークを取得できませんでした。'

        throw error
      } finally {
        isLoading.value = false

        loadPromise = null
      }
    })()

    await loadPromise
  }

  const add = (questionId: number): void => {
    if (isBookmarked(questionId)) {
      return
    }

    const previous = items.value

    setItems(addBookmarkItem(items.value, questionId))

    void bookmarkApi
      .add(questionId)
      .then((savedItem) => {
        setItems([
          savedItem,
          ...items.value.filter((item) => item.questionId !== questionId),
        ])
      })
      .catch((error) => {
        setItems(previous)

        errorMessage.value =
          error instanceof Error
            ? error.message
            : 'ブックマークを追加できませんでした。'
      })
  }

  const remove = (questionId: number): void => {
    if (!isBookmarked(questionId)) {
      return
    }

    const previous = items.value

    setItems(removeBookmarkItem(items.value, questionId))

    void bookmarkApi.remove(questionId).catch((error) => {
      setItems(previous)

      errorMessage.value =
        error instanceof Error
          ? error.message
          : 'ブックマークを解除できませんでした。'
    })
  }

  const toggle = (questionId: number): void => {
    if (isBookmarked(questionId)) {
      remove(questionId)
      return
    }

    add(questionId)
  }

  void reload().catch(() => {
    // StoreのerrorMessageへ保存します。
  })

  return {
    items,
    count,
    isLoading,
    isLoaded,
    errorMessage,
    isBookmarked,
    add,
    remove,
    toggle,
    reload,
    clear,
  }
})
