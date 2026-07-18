import { STORAGE_KEYS } from '@/constants/storageKeys'
import type { BookmarkItem } from '@/types/bookmark'
import { readJsonStorage, writeJsonStorage } from '@/utils/storage'

/**
 * localStorageからブックマークを読み込みます。
 *
 * 旧形式の number[] が残っていた場合は、
 * BookmarkItem[] へ変換します。
 */
export const loadBookmarkItems = (): BookmarkItem[] => {
  const stored = readJsonStorage<unknown>(STORAGE_KEYS.BOOKMARKS, [])

  if (!Array.isArray(stored)) {
    return []
  }

  const fallbackCreatedAt = new Date().toISOString()

  const normalizedItems = stored.flatMap<BookmarkItem>((item) => {
    // 旧形式：問題IDだけを保存していた場合
    if (typeof item === 'number' && Number.isInteger(item)) {
      return [
        {
          questionId: item,
          createdAt: fallbackCreatedAt,
        },
      ]
    }

    // 現在の形式
    if (typeof item === 'object' && item !== null && 'questionId' in item && 'createdAt' in item) {
      const questionId = Reflect.get(item, 'questionId')
      const createdAt = Reflect.get(item, 'createdAt')

      if (
        typeof questionId === 'number' &&
        Number.isInteger(questionId) &&
        typeof createdAt === 'string'
      ) {
        return [
          {
            questionId,
            createdAt,
          },
        ]
      }
    }

    return []
  })

  // 同じ問題が重複していた場合は、最新の1件だけ残します。
  const uniqueItems = new Map<number, BookmarkItem>()

  normalizedItems
    .sort((a, b) => {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
    .forEach((item) => {
      if (!uniqueItems.has(item.questionId)) {
        uniqueItems.set(item.questionId, item)
      }
    })

  return [...uniqueItems.values()]
}

/**
 * ブックマークをlocalStorageへ保存します。
 */
export const saveBookmarkItems = (items: BookmarkItem[]): void => {
  writeJsonStorage(STORAGE_KEYS.BOOKMARKS, items)
}

/**
 * ブックマークを追加します。
 *
 * すでに登録済みの場合は、そのまま返します。
 */
export const addBookmarkItem = (items: BookmarkItem[], questionId: number): BookmarkItem[] => {
  const alreadyExists = items.some((item) => item.questionId === questionId)

  if (alreadyExists) {
    return items
  }

  return [
    {
      questionId,
      createdAt: new Date().toISOString(),
    },
    ...items,
  ]
}

/**
 * 指定した問題をブックマークから解除します。
 */
export const removeBookmarkItem = (items: BookmarkItem[], questionId: number): BookmarkItem[] => {
  return items.filter((item) => item.questionId !== questionId)
}

/**
 * 新しく追加した順へ並べ替えます。
 */
export const sortBookmarkItemsByNewest = (items: BookmarkItem[]): BookmarkItem[] => {
  return [...items].sort((a, b) => {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })
}
