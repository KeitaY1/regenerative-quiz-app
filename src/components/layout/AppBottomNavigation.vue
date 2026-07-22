<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import AppNavigationIcon from '@/components/layout/AppNavigationIcon.vue'
import { isNavigationItemActive, navigationItems } from '@/components/layout/navigation'

const route = useRoute()
</script>

<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-40 border-t border-app-border bg-app-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    aria-label="メインメニュー"
  >
    <ul class="mx-auto grid h-16 max-w-lg grid-cols-4">
      <li v-for="item in navigationItems" :key="item.path">
        <RouterLink
          :to="item.path"
          class="relative flex h-full min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:text-xs"
          :class="
            isNavigationItemActive(item.path, route.path)
              ? 'text-primary'
              : 'text-app-muted hover:text-app-text'
          "
          :aria-current="isNavigationItemActive(item.path, route.path) ? 'page' : undefined"
        >
          <AppNavigationIcon :icon="item.icon" class="size-6 shrink-0" />
          <span class="max-w-full truncate">{{ item.mobileLabel }}</span>
          <span
            v-if="isNavigationItemActive(item.path, route.path)"
            class="absolute bottom-1 h-0.5 w-8 rounded-full bg-primary"
            aria-hidden="true"
          />
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
