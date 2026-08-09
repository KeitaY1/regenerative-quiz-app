<script setup lang="ts">
/*
 * PC・モバイルのナビゲーションを切り替え、認証済み画面では復元モーダルも配置する。
 * 各Viewが復元判定中で未描画でも、ログイン済みならルート横断で提示できる構成にする。
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppBottomNavigation from '@/components/layout/AppBottomNavigation.vue'
import AppMobileHeader from '@/components/layout/AppMobileHeader.vue'
import AppQuizSessionHeader from '@/components/layout/AppQuizSessionHeader.vue'
import AppTopHeader from '@/components/layout/AppTopHeader.vue'
import {
  isConfirmationTestSessionPath,
  shouldMountQuizResumeModal,
} from '@/components/layout/navigation'
import QuizResumeModal from '@/components/quiz/QuizResumeModal.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const authStore = useAuthStore()

// 通常クイズと確認テストの受験中は下部ナビゲーションを隠し、問題へ集中できる幅を確保する。
const isQuizSessionRoute = computed(
  () => route.path === ROUTES.QUIZ || route.path === ROUTES.EXPLANATION,
)
const isConfirmationTestSessionRoute = computed(() =>
  isConfirmationTestSessionPath(route.path),
)
const isFocusedSessionRoute = computed(
  () => isQuizSessionRoute.value || isConfirmationTestSessionRoute.value,
)
const canMountQuizResumeModal = computed(() => shouldMountQuizResumeModal(route.path))
</script>

<template>
  <div class="min-h-screen bg-app-background">
    <AppTopHeader />
    <AppQuizSessionHeader v-if="isQuizSessionRoute" />
    <AppMobileHeader v-else />

    <main
      class="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8"
      :class="
        isFocusedSessionRoute
          ? 'pb-[calc(2.5rem+env(safe-area-inset-bottom))]'
          : 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10'
      "
    >
      <slot />
    </main>

    <AppBottomNavigation v-if="!isFocusedSessionRoute" />

    <QuizResumeModal v-if="authStore.isAuthenticated && canMountQuizResumeModal" />
  </div>
</template>
