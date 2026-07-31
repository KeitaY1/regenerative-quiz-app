/*
 * 認証ユーザーのブックマーク一覧を画面間で共有するStore。
 * API通信と楽観的更新を管理し、配列操作はbookmarkServiceへ委譲する。
 */
import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { bookmarkApi } from '@/services/api/bookmarkApi'
import {
  addBookmarkItem,
  removeBookmarkItem,
  sortBookmarkItemsByNewest,
} from '@/services/bookmark/bookmarkService'
import type { BookmarkItem } from '@/types/bookmark'
import { useAuthStore } from '@/stores/authStore'

// 複数コンポーネントから同時にreloadされても、一覧APIは1回だけ実行する。
let loadPromise: Promise<void> | null = null

export const useBookmarkStore = defineStore('bookmark', () => {
  const items = ref<BookmarkItem[]>([])

  const isLoading = ref(false)

  const isLoaded = ref(false)

  const errorMessage = ref('')

  // キャッシュがどの認証ユーザーに属するかを記録し、ユーザー切替時の混在を防ぐ。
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

  /** 現在のユーザーについて、必要な場合だけサーバーの一覧でStoreを更新する。 */
  const reload = async (force = false): Promise<void> => {
    const userId = getCurrentUserId()

    if (!userId) {
      clear()
      return
    }

    if (!force && isLoaded.value && loadedForUserId.value === userId) {
      // 同じユーザーの取得済みデータは再利用し、画面ごとの重複通信を避ける。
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
          // 通信中にログアウト・ユーザー切替が起きた場合、古い結果を反映しない。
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

  // クリック直後に表示へ反映し、API失敗時だけ直前の配列へ戻す楽観的更新。
  const add = (questionId: number): void => {
    if (isBookmarked(questionId)) {
      return
    }

    const previous = items.value

    setItems(addBookmarkItem(items.value, questionId))

    void bookmarkApi
      .add(questionId)
      .then((savedItem) => {
        // 仮の追加日時をサーバーが確定したBookmarkItemで置き換える。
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
      // 削除に失敗した場合は、操作前の一覧を復元する。
      setItems(previous)

      errorMessage.value =
        error instanceof Error
          ? error.message
          : 'ブックマークを解除できませんでした。'
    })
  }

  const toggle = (questionId: number): void => {
    if (!getCurrentUserId()) {
      return
    }

    if (isBookmarked(questionId)) {
      remove(questionId)
      return
    }

    add(questionId)
  }

  watch(getCurrentUserId, (userId, previousUserId) => {
    if (userId !== previousUserId) {
      // 認証境界を越えたブックマーク状態を、次のユーザーへ一瞬でも表示しない。
      clear()
    }
  })

  // 認証済みで生成された場合だけ一覧を準備し、ゲスト表示ではAPI取得自体を開始しない。
  if (getCurrentUserId()) {
    void reload().catch(() => {
      // StoreのerrorMessageへ保存します。
    })
  }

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
