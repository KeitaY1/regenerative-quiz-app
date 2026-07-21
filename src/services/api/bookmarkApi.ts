/* ブックマークStoreとNetlify Functionの間で、一覧・登録・解除のHTTP仕様を隠蔽する。 */
import { apiRequest } from './apiClient'
import type { BookmarkResponse } from '@/types/persistence'

export const bookmarkApi = {
  // userIdは送らず、共通クライアントが付与するトークンからサーバー側で所有者を決定する。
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
