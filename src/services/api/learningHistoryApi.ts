import type { LearningHistoryItem } from '@/types/learningHistory'
import { apiRequest } from './apiClient'

export const learningHistoryApi = {
  list: (): Promise<LearningHistoryItem[]> => apiRequest('learning-histories'),
}
