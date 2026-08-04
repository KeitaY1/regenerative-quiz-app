<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import AppLoginButton from '@/components/layout/AppLoginButton.vue'
import AppNavigationIcon from '@/components/layout/AppNavigationIcon.vue'
import AppRestrictedNavigationItem from '@/components/layout/AppRestrictedNavigationItem.vue'
import AppUserMenu from '@/components/layout/AppUserMenu.vue'
import { isNavigationItemActive, navigationItems } from '@/components/layout/navigation'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const authStore = useAuthStore()
</script>

<template>
  <header
    class="sticky top-0 z-40 hidden border-b border-app-border bg-app-surface/95 backdrop-blur lg:block"
  >
    <meta name="robots" content="noindex, nofollow">
    <div class="mx-auto flex h-16 w-full max-w-7xl items-stretch gap-6 px-8">
      <RouterLink
        :to="ROUTES.QUIZ_START"
        class="flex shrink-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        aria-label="再生医療クイズのクイズ開始画面へ移動"
      >
        <span
          class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            class="size-6"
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
            <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
          </svg>
        </span>

        <span class="hidden whitespace-nowrap text-lg font-black text-app-text xl:inline">
          再生医療クイズ
        </span>
      </RouterLink>

      <nav class="min-w-0 flex-1" aria-label="メインメニュー">
        <ul class="flex h-full items-stretch justify-center gap-1 xl:gap-3">
          <li v-for="item in navigationItems" :key="item.path" class="flex">
            <RouterLink
              v-if="!item.requiresAuth || authStore.isAuthenticated"
              :to="item.path"
              class="relative flex min-h-11 items-center gap-2 px-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset xl:px-4 xl:text-base"
              :class="
                isNavigationItemActive(item.path, route.path)
                  ? 'text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-primary xl:after:inset-x-4'
                  : 'text-slate-700 hover:text-primary-hover'
              "
              :aria-current="isNavigationItemActive(item.path, route.path) ? 'page' : undefined"
            >
              <AppNavigationIcon :icon="item.icon" class="size-5 shrink-0" />
              <span>{{ item.label }}</span>
            </RouterLink>

            <AppRestrictedNavigationItem v-else :item="item" placement="top" />
          </li>
        </ul>
      </nav>

      <div class="flex shrink-0 items-center">
        <AppUserMenu v-if="authStore.isAuthenticated" />
        <AppLoginButton v-else />
      </div>
    </div>
  </header>
</template>
