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
import QuizResumeModal from '@/components/quiz/QuizResumeModal.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const authStore = useAuthStore()

// 回答・解説中だけ通常のモバイルナビゲーションを隠し、学習操作だけを表示する。
const isQuizSessionRoute = computed(() => {
  return route.path === ROUTES.QUIZ || route.path === ROUTES.EXPLANATION
})
</script>

<template>
  <div class="min-h-screen bg-app-background">
    <AppTopHeader />
    <AppQuizSessionHeader v-if="isQuizSessionRoute" />
    <AppMobileHeader v-else />

    <main
      class="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8"
      :class="isQuizSessionRoute ? 'pb-10' : 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10'"
    >
      <slot />
    </main>

    <AppBottomNavigation v-if="!isQuizSessionRoute" />

    <QuizResumeModal v-if="authStore.isAuthenticated" />
  </div>
</template>
