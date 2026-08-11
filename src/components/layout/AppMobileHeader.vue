<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AppLoginButton from '@/components/layout/AppLoginButton.vue'
import AppUserMenu from '@/components/layout/AppUserMenu.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const authStore = useAuthStore()
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b border-app-border bg-app-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden"
  >
    <div class="mx-auto grid h-16 w-full max-w-lg grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
      <span aria-hidden="true" />

      <RouterLink
        :to="ROUTES.QUIZ_START"
        class="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        aria-label="細胞培養スタディのクイズ開始画面へ移動"
      >
        <span
          class="hidden size-9 shrink-0 items-center justify-center rounded-full bg-primary text-white sm:flex"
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

        <span class="truncate text-base font-black text-app-text sm:text-lg">
          細胞培養スタディ
        </span>
      </RouterLink>

      <div class="justify-self-end">
        <AppUserMenu v-if="authStore.isAuthenticated" />
        <AppLoginButton v-else />
      </div>
    </div>
  </header>
</template>
