/*
 * 画面URL、ルート名、認証メタ情報とグローバルガードを定義する。
 * 保護画面の認証確認に加え、履歴詳細の直リンクに必要なデータ取得も遷移確定前に行う。
 */
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useHistoryStore } from '@/stores/historyStore'

import BookmarkView from '@/views/bookmark/BookmarkView.vue'
import HistoryDetailView from '@/views/history/HistoryDetailView.vue'
import HistoryView from '@/views/history/HistoryView.vue'
import ExplanationView from '@/views/quiz/ExplanationView.vue'
import HomeView from '@/views/quiz/HomeView.vue'
import QuizView from '@/views/quiz/QuizView.vue'
import ResultView from '@/views/quiz/ResultView.vue'
import ReviewQueueView from '@/views/review/ReviewQueueView.vue'

import ForgotPasswordView from '@/views/auth/ForgotPasswordView.vue'
import LoginView from '@/views/auth/LoginView.vue'
import ResetPasswordView from '@/views/auth/ResetPasswordView.vue'
import SignUpView from '@/views/auth/SignUpView.vue'
import VerifyEmailView from '@/views/auth/VerifyEmailView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    guestOnly?: boolean
  }
}

// URL組み立てとルート定義で同じparam名を使い、履歴詳細の直リンクを一貫させる。
export const ROUTES = {
  HOME: '/',
  QUIZ_START: '/',
  QUIZ: '/quiz',
  EXPLANATION: '/quiz/explanation',
  RESULT: '/quiz/result',
  REVIEW_QUEUE: '/review',

  LEARNING_HISTORY: '/history',
  LEARNING_HISTORY_DETAIL: '/history/:historyId',

  /**
   * 第1段階で生成したSidebarとの互換用です。
   */
  HISTORY: '/history',

  BOOKMARK: '/bookmark',

  LOGIN: '/login',
  SIGN_UP: '/signup',
  VERIFY_EMAIL: '/verify-email',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
} as const

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES]

export const ROUTE_NAMES = {
  HISTORY_DETAIL: 'history-detail',
} as const

export const buildHistoryDetailPath = (historyId: string): string => {
  // セッションIDをpath segmentとして安全に埋め込む。
  return `${ROUTES.LEARNING_HISTORY}/` + encodeURIComponent(historyId)
}

// 認証必須画面で共有し、各ルートのrequiresAuth指定漏れを避ける。
const protectedMeta = {
  requiresAuth: true,
} as const

const routes: RouteRecordRaw[] = [
  {
    path: ROUTES.HOME,
    name: 'home',
    component: HomeView,
    meta: protectedMeta,
  },
  {
    path: ROUTES.QUIZ,
    name: 'quiz',
    component: QuizView,
    meta: protectedMeta,
  },
  {
    path: ROUTES.EXPLANATION,
    name: 'quiz-explanation',
    component: ExplanationView,
    meta: protectedMeta,
  },
  {
    path: ROUTES.RESULT,
    name: 'quiz-result',
    component: ResultView,
    meta: protectedMeta,
  },
  {
    path: ROUTES.REVIEW_QUEUE,
    name: 'review-queue',
    component: ReviewQueueView,
    meta: protectedMeta,
  },
  {
    path: ROUTES.LEARNING_HISTORY,
    name: 'learning-history',
    component: HistoryView,
    meta: protectedMeta,
  },
  {
    path: ROUTES.LEARNING_HISTORY_DETAIL,
    name: ROUTE_NAMES.HISTORY_DETAIL,
    component: HistoryDetailView,
    // Router paramはhistoryId propとしてViewへ渡し、View内でroute.paramsを再解釈しない。
    props: true,
    meta: {
      requiresAuth: true,
    },
  },
  {
    path: ROUTES.BOOKMARK,
    name: 'bookmark',
    component: BookmarkView,
    meta: protectedMeta,
  },
  {
    path: ROUTES.LOGIN,
    name: 'login',
    component: LoginView,
    meta: {
      guestOnly: true,
    },
  },
  {
    path: ROUTES.SIGN_UP,
    name: 'sign-up',
    component: SignUpView,
    meta: {
      guestOnly: true,
    },
  },
  {
    path: ROUTES.VERIFY_EMAIL,
    name: 'verify-email',
    component: VerifyEmailView,
    meta: {
      guestOnly: true,
    },
  },
  {
    path: ROUTES.FORGOT_PASSWORD,
    name: 'forgot-password',
    component: ForgotPasswordView,
    meta: {
      guestOnly: true,
    },
  },
  {
    path: ROUTES.RESET_PASSWORD,
    name: 'reset-password',
    component: ResetPasswordView,
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: ROUTES.HOME,
  },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return {
      top: 0,
    }
  },
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  // リロード直後は永続セッションの復元を待ってから、認証要否を判定する。
  if (!authStore.isInitialized) {
    await authStore.initialize()
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    // ログイン後に元の詳細URLへ戻せるよう、クエリへ遷移先全体を保持する。
    return {
      path: ROUTES.LOGIN,
      query: {
        redirect: to.fullPath,
      },
    }
  }

  if (to.meta.guestOnly && authStore.isAuthenticated) {
    // 認証済みユーザーがログイン・登録画面へ戻るのを防ぐ。
    return {
      path: ROUTES.QUIZ_START,
    }
  }

  if (to.name === ROUTE_NAMES.HISTORY_DETAIL && authStore.isAuthenticated) {
    // path paramは外部入力として扱い、空文字とサーバー側DB列長をここでも確認する。
    const routeValue = to.params.historyId
    const historyId = typeof routeValue === 'string' ? routeValue : ''

    if (!historyId.trim() || historyId.length > 100) {
      return {
        path: ROUTES.LEARNING_HISTORY,
      }
    }

    const historyStore = useHistoryStore()

    // 一覧未読込の直リンクでは詳細APIを待ち、存在確認前に一覧画面へ戻さない。
    const loadResult = await historyStore.loadHistoryById(historyId)

    if (loadResult.status === 'unauthenticated') {
      return {
        path: ROUTES.LOGIN,
        query: {
          redirect: to.fullPath,
        },
      }
    }

    if (loadResult.status === 'not-found') {
      // 所有者不一致もAPIでは404となるため、内容を表示せず一覧へ戻す。
      return {
        path: ROUTES.LEARNING_HISTORY,
      }
    }
  }

  return true
})

export default router
