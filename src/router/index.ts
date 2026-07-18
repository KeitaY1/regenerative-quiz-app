import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/quiz/HomeView.vue'
import QuizView from '@/views/quiz/QuizView.vue'
import ExplanationView from '@/views/quiz/ExplanationView.vue'
import ResultView from '@/views/quiz/ResultView.vue'
import ReviewQueueView from '@/views/review/ReviewQueueView.vue'
import HistoryView from '@/views/history/HistoryView.vue'
import HistoryDetailView from '@/views/history/HistoryDetailView.vue'
import BookmarkView from '@/views/bookmark/BookmarkView.vue'

export const ROUTES = {
  HOME: '/',
  QUIZ_START: '/quiz/start',
  QUIZ: '/quiz',
  EXPLANATION: '/quiz/explanation',
  RESULT: '/quiz/result',
  REVIEW_QUEUE: '/review',
  LEARNING_HISTORY: '/history',
  LEARNING_HISTORY_DETAIL: '/history/:historyId',
  BOOKMARK: '/bookmark',
} as const

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES]

/**
 * 学習履歴詳細画面のURLを生成します。
 */
export const buildHistoryDetailPath = (historyId: string): string => {
  console.log('historyId:', historyId)
  return `/history/${encodeURIComponent(historyId)}`
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    {
      path: ROUTES.HOME,
      name: 'home',
      component: HomeView,
    },
    {
      path: ROUTES.QUIZ,
      name: 'quiz',
      component: QuizView,
    },
    {
      path: ROUTES.EXPLANATION,
      name: 'quiz-explanation',
      component: ExplanationView,
    },
    {
      path: ROUTES.RESULT,
      name: 'quiz-result',
      component: ResultView,
    },
    {
      path: ROUTES.REVIEW_QUEUE,
      name: 'review-queue',
      component: ReviewQueueView,
    },
    {
      path: ROUTES.LEARNING_HISTORY,
      name: 'learning-history',
      component: HistoryView,
    },
    {
      path: ROUTES.LEARNING_HISTORY_DETAIL,
      name: 'learning-history-detail',
      component: HistoryDetailView,
    },
    {
      path: ROUTES.BOOKMARK,
      name: 'bookmark',
      component: BookmarkView,
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: ROUTES.HOME,
    },
  ],

  scrollBehavior() {
    return {
      top: 0,
    }
  },
})

export default router
