<script setup lang="ts">
/* PCサイドバーとモバイルナビゲーションを切り替え、各保護画面の共通レイアウトを提供する。 */
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import AppMobileHeader from '@/components/layout/AppMobileHeader.vue'
import AppMobileDrawer from '@/components/layout/AppMobileDrawer.vue'
import { ROUTES } from '@/router'

const route = useRoute()

// Drawerの表示中だけbodyスクロールを止めるため、コンポーネント破棄時にも必ず解除する。
const isMobileMenuOpen = ref(false)

/**
 * Tailwind CSSのlgブレークポイントと同じ1024pxを使用します。
 */
const desktopMediaQuery = window.matchMedia('(min-width: 1024px)')

/**
 * クイズ回答中・解説表示中は、
 * モバイル用ハンバーガーメニューを表示しません。
 */
const isQuizSessionRoute = computed(() => {
  return (
    route.path === ROUTES.QUIZ
    || route.path === ROUTES.EXPLANATION
  )
})

const openMobileMenu = (): void => {
  if (isQuizSessionRoute.value) {
    return
  }

  isMobileMenuOpen.value = true
}

const closeMobileMenu = (): void => {
  isMobileMenuOpen.value = false
}

/**
 * PC幅になった場合は、
 * モバイルドロワーを自動的に閉じます。
 *
 * スマホ幅になった場合は何もしないため、
 * ドロワーが自動で開くことはありません。
 */
const handleViewportChange = (
  event: MediaQueryListEvent,
): void => {
  if (event.matches) {
    closeMobileMenu()
  }
}

/**
 * メニュー表示中は、背景ページのスクロールを停止します。
 */
watch(
  isMobileMenuOpen,
  (isOpen) => {
    document.body.style.overflow = isOpen
      ? 'hidden'
      : ''
  },
)

/**
 * ルートが切り替わった場合は、
 * 開いているモバイルメニューを閉じます。
 */
watch(
  () => route.fullPath,
  () => {
    closeMobileMenu()
  },
)

/**
 * クイズ画面へ移動した場合も、
 * 念のためモバイルメニューを閉じます。
 */
watch(
  isQuizSessionRoute,
  (isQuizRoute) => {
    if (isQuizRoute) {
      closeMobileMenu()
    }
  },
)

onMounted(() => {
  desktopMediaQuery.addEventListener(
    'change',
    handleViewportChange,
  )

  /**
   * 初期表示時点ですでにPC幅の場合も、
   * モバイルメニューを閉じた状態にします。
   */
  if (desktopMediaQuery.matches) {
    closeMobileMenu()
  }
})

onBeforeUnmount(() => {
  // 画面遷移後にwindow listenerやbodyの副作用を残さない。
  desktopMediaQuery.removeEventListener(
    'change',
    handleViewportChange,
  )

  document.body.style.overflow = ''
})
</script>

<template>
  <div class="min-h-screen bg-slate-50">
    <!-- PC用左サイドバー -->
    <AppSidebar />

    <!--
      通常ページのモバイル用ヘッダー。
      クイズ回答中と解説中は表示しません。
    -->
    <AppMobileHeader
      v-if="!isQuizSessionRoute"
      @open-menu="openMobileMenu"
    />

    <!-- モバイル用ドロワーメニュー -->
    <AppMobileDrawer
      v-if="isMobileMenuOpen && !isQuizSessionRoute"
      @close="closeMobileMenu"
    />

    <!--
      PCでは固定サイドバーの幅だけ左余白を確保します。
    -->
    <div class="min-h-screen lg:pl-64">
      <main
        class="min-h-screen px-4 pb-8 sm:px-6 lg:px-8"
        :class="
          isQuizSessionRoute
            ? 'pt-5 lg:pt-8'
            : 'pt-21 lg:pt-8'
        "
      >
        <slot />
      </main>
    </div>
  </div>
</template>
