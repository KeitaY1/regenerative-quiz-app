import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  addBookmarkItem,
  loadBookmarkItems,
  removeBookmarkItem,
  saveBookmarkItems,
  sortBookmarkItemsByNewest,
} from '@/services/bookmark/bookmarkService'
import type { BookmarkItem } from '@/types/bookmark'

export const useBookmarkStore = defineStore('bookmark', () => {
  const items = ref<BookmarkItem[]>(sortBookmarkItemsByNewest(loadBookmarkItems()))

  const count = computed(() => {
    return items.value.length
  })

  /**
   * 指定した問題がブックマーク済みか判定します。
   */
  const isBookmarked = (questionId: number): boolean => {
    return items.value.some((item) => item.questionId === questionId)
  }

  /**
   * ストアとlocalStorageを同時に更新します。
   */
  const persist = (nextItems: BookmarkItem[]): void => {
    items.value = sortBookmarkItemsByNewest(nextItems)

    saveBookmarkItems(items.value)
  }

  const add = (questionId: number): void => {
    persist(addBookmarkItem(items.value, questionId))
  }

  const remove = (questionId: number): void => {
    persist(removeBookmarkItem(items.value, questionId))
  }

  const toggle = (questionId: number): void => {
    if (isBookmarked(questionId)) {
      remove(questionId)
      return
    }

    add(questionId)
  }

  /**
   * localStorageから再読み込みします。
   *
   * 別画面で変更された状態を再取得したい場合に使用できます。
   */
  const reload = (): void => {
    items.value = sortBookmarkItemsByNewest(loadBookmarkItems())
  }

  return {
    items,
    count,
    isBookmarked,
    add,
    remove,
    toggle,
    reload,
  }
})
