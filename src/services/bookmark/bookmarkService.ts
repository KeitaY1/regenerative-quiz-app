/* ブックマークStoreの楽観的更新で使う、一覧の追加・削除・並べ替えを純粋関数として提供する。 */
import type { BookmarkItem } from '@/types/bookmark'

/**
 * ブックマークをメモリ上の一覧へ追加します。
 * 永続化はbookmarkStoreからNetlify Function経由で行います。
 */
export const addBookmarkItem = (
  items: BookmarkItem[],
  questionId: number,
): BookmarkItem[] => {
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
 * 指定した問題をメモリ上の一覧から取り除きます。
 */
export const removeBookmarkItem = (
  items: BookmarkItem[],
  questionId: number,
): BookmarkItem[] => {
  return items.filter((item) => item.questionId !== questionId)
}

/**
 * 新しく追加した順へ並べ替えます。
 */
export const sortBookmarkItemsByNewest = (
  items: BookmarkItem[],
): BookmarkItem[] => {
  return [...items].sort((first, second) => {
    return (
      new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
    )
  })
}
