import { ROUTES } from '@/router/routes'

export type NavigationIcon = 'quiz' | 'review' | 'bookmark' | 'history' | 'confirmation-test'

export type NavigationItem = {
  label: string
  mobileLabel: string
  path: string
  icon: NavigationIcon
  requiresAuth: boolean
}

export const navigationItems: NavigationItem[] = [
  {
    label: 'クイズ',
    mobileLabel: 'クイズ',
    path: ROUTES.QUIZ_START,
    icon: 'quiz',
    requiresAuth: false,
  },
  {
    label: '確認テスト',
    mobileLabel: '確認テスト',
    path: ROUTES.CONFIRMATION_TEST,
    icon: 'confirmation-test',
    requiresAuth: true,
  },
  {
    label: '復習',
    mobileLabel: '復習',
    path: ROUTES.REVIEW_QUEUE,
    icon: 'review',
    requiresAuth: true,
  },
  {
    label: 'ブックマーク',
    mobileLabel: 'ブックマーク',
    path: ROUTES.BOOKMARK,
    icon: 'bookmark',
    requiresAuth: true,
  },
  {
    label: '学習履歴',
    mobileLabel: '履歴',
    path: ROUTES.LEARNING_HISTORY,
    icon: 'history',
    requiresAuth: true,
  },
]

/** クイズ進行ルートと履歴詳細を、それぞれ親メニューの現在地として扱う。 */
export const isNavigationItemActive = (path: string, currentPath: string): boolean => {
  if (path === ROUTES.QUIZ_START) {
    return (
      currentPath === ROUTES.QUIZ_START ||
      currentPath === ROUTES.QUIZ ||
      currentPath.startsWith(`${ROUTES.QUIZ}/`)
    )
  }

  return currentPath === path || currentPath.startsWith(`${path}/`)
}

export const isConfirmationTestSessionPath = (currentPath: string): boolean => {
  return currentPath.startsWith(`${ROUTES.CONFIRMATION_TEST}/attempt/`)
}

export const shouldMountQuizResumeModal = (currentPath: string): boolean => {
  return !isConfirmationTestSessionPath(currentPath)
}
