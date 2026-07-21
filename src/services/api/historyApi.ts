/* 学習履歴の一覧・詳細・保存・週間回答数をNetlify Functions経由で取得するAPI層。 */
import { apiRequest } from './apiClient'
import type { HistoryResponse, SaveHistoryRequest } from '@/types/persistence'

export const historyApi = {
  list(): Promise<HistoryResponse[]> {
    return apiRequest<HistoryResponse[]>('histories')
  },

  getById(historyId: string): Promise<HistoryResponse> {
    // 履歴IDはURLクエリへ入るため、区切り文字として解釈されないようエンコードする。
    return apiRequest<HistoryResponse>(
      `history-detail?historyId=${encodeURIComponent(historyId)}`,
    )
  },

  save(request: SaveHistoryRequest): Promise<HistoryResponse> {
    return apiRequest<HistoryResponse>('histories', {
      method: 'POST',
      body: JSON.stringify(request),
    })
  },

  getWeeklyAnswerCount(): Promise<{ count: number }> {
    // サーバーが利用者のローカル月曜0時をUTCへ変換できるよう、ブラウザのoffsetを渡す。
    const timezoneOffsetMinutes = new Date().getTimezoneOffset()

    return apiRequest<{
      count: number
    }>(`weekly-answer-count?timezoneOffsetMinutes=${timezoneOffsetMinutes}`)
  },
}
