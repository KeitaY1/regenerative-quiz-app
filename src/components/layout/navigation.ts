import { ROUTES } from '@/router/routes'

export type NavigationIcon = 'quiz' | 'review' | 'bookmark' | 'history'

export type NavigationItem = {
  label: string
  mobileLabel: string
  path: string
  icon: NavigationIcon
}

export const navigationItems: NavigationItem[] = [
  {
    label: 'クイズ',
    mobileLabel: 'クイズ',
    path: ROUTES.QUIZ_START,
    icon: 'quiz',
  },
  {
    label: '復習',
    mobileLabel: '復習',
    path: ROUTES.REVIEW_QUEUE,
    icon: 'review',
  },
  {
    label: 'ブックマーク',
    mobileLabel: 'ブックマーク',
    path: ROUTES.BOOKMARK,
    icon: 'bookmark',
  },
  {
    label: '学習履歴',
    mobileLabel: '履歴',
    path: ROUTES.LEARNING_HISTORY,
    icon: 'history',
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
