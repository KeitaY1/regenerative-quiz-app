<script setup lang="ts">
/* PC幅で常時表示する主要画面ナビゲーションと認証ユーザーパネル。 */
import { RouterLink, useRoute } from 'vue-router'
import AuthUserPanel from '@/components/auth/AuthUserPanel.vue'
import { ROUTES } from '@/router'

type NavigationItem = {
  label: string
  path: string
  icon:
    | 'quiz'
    | 'review'
    | 'history'
    | 'bookmark'
}

const route = useRoute()

const navigationItems: NavigationItem[] = [
  {
    label: 'クイズ',
    path: ROUTES.QUIZ_START,
    icon: 'quiz',
  },
  {
    label: '復習機能',
    path: ROUTES.REVIEW_QUEUE,
    icon: 'review',
  },
  {
    label: '学習履歴',
    path: ROUTES.HISTORY,
    icon: 'history',
  },
  {
    label: 'ブックマーク',
    path: ROUTES.BOOKMARK,
    icon: 'bookmark',
  },
]

const isActivePath = (
  path: string,
): boolean => {
  // 「/」だけはprefix一致にすると全画面でactiveになるため、完全一致として扱う。
  if (path === ROUTES.QUIZ_START) {
    return route.path === ROUTES.QUIZ_START
  }

  return (
    route.path === path
    || route.path.startsWith(`${path}/`)
  )
}
</script>

<template>
  <aside
    class="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex"
    aria-label="メインメニュー"
  >
    <div class="flex h-24 items-center px-6">
      <RouterLink
        :to="ROUTES.QUIZ_START"
        class="flex items-center gap-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
        aria-label="再生医療クイズのクイズ画面へ移動"
      >
        <div
          class="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            class="size-7"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              d="M12 21c4.5-2.6 7-6.2 7-10.2C19 6.5 15.9 3 12 3S5 6.5 5 10.8C5 14.8 7.5 18.4 12 21Z"
            />
            <path d="M8.5 12.5c2.8 0 5-2.2 5-5" />
            <path d="M10 16c0-3.2 2.4-5.8 5.5-6.3" />
            <circle
              cx="9"
              cy="9"
              r="1"
              fill="currentColor"
              stroke="none"
            />
          </svg>
        </div>

        <span
          class="whitespace-nowrap text-xl font-black text-emerald-800"
        >
          再生医療クイズ
        </span>
      </RouterLink>
    </div>

    <nav class="flex-1 overflow-y-auto px-4 py-3">
      <ul class="space-y-2">
        <li
          v-for="item in navigationItems"
          :key="item.path"
        >
          <RouterLink
            :to="item.path"
            class="flex min-h-14 items-center gap-4 rounded-xl border-l-4 px-4 text-base font-bold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
            :class="
              isActivePath(item.path)
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                : 'border-transparent text-slate-700 hover:bg-slate-50 hover:text-slate-950'
            "
            :aria-current="
              isActivePath(item.path)
                ? 'page'
                : undefined
            "
          >
            <svg
              v-if="item.icon === 'quiz'"
              viewBox="0 0 24 24"
              fill="none"
              class="size-6 shrink-0"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m3 11 9-8 9 8" />
              <path d="M5 10v10h14V10" />
              <path d="M9 20v-6h6v6" />
            </svg>

            <svg
              v-else-if="item.icon === 'review'"
              viewBox="0 0 24 24"
              fill="none"
              class="size-6 shrink-0"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M8 6h13" />
              <path d="M8 12h13" />
              <path d="M8 18h13" />
              <path d="m3 6 1 1 2-2" />
              <path d="m3 12 1 1 2-2" />
              <path d="m3 18 1 1 2-2" />
            </svg>

            <svg
              v-else-if="item.icon === 'history'"
              viewBox="0 0 24 24"
              fill="none"
              class="size-6 shrink-0"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 3v6h6" />
              <path d="M12 7v5l3 2" />
            </svg>

            <svg
              v-else
              viewBox="0 0 24 24"
              fill="none"
              class="size-6 shrink-0"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path
                d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"
              />
            </svg>

            <span>{{ item.label }}</span>
          </RouterLink>
        </li>
      </ul>
    </nav>

    <div class="border-t border-slate-200 p-4">
      <AuthUserPanel compact />
    </div>
  </aside>
</template>
