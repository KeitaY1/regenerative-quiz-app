import { apiRequest } from './apiClient'
import type { BookmarkResponse } from '@/types/persistence'

export const bookmarkApi = {
  list(): Promise<BookmarkResponse[]> {
    return apiRequest<BookmarkResponse[]>('bookmarks')
  },

  add(questionId: number): Promise<BookmarkResponse> {
    return apiRequest<BookmarkResponse>('bookmarks', {
      method: 'POST',
      body: JSON.stringify({
        questionId,
      }),
    })
  },

  remove(questionId: number): Promise<void> {
    return apiRequest<void>(`bookmarks?questionId=${questionId}`, {
      method: 'DELETE',
    })
  },
}
