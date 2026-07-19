import { apiRequest } from './apiClient'
import type { HistoryResponse, SaveHistoryRequest } from '@/types/persistence'

export const historyApi = {
  list(): Promise<HistoryResponse[]> {
    return apiRequest<HistoryResponse[]>('histories')
  },

  getById(historyId: string): Promise<HistoryResponse> {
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
    const timezoneOffsetMinutes = new Date().getTimezoneOffset()

    return apiRequest<{
      count: number
    }>(`weekly-answer-count?timezoneOffsetMinutes=${timezoneOffsetMinutes}`)
  },
}
