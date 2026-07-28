<script setup lang="ts">
/*
 * ヘッダーのユーザー情報とログアウト操作を、PC・モバイル共通で提供する。
 * 外側操作・フォーカス移動・認証処理を区別し、操作途中でメニュー項目を失わないよう管理する。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppAlert from '@/components/common/AppAlert.vue'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const isOpen = ref(false)
const isSigningOut = ref(false)

const initial = computed(() => {
  return authStore.displayName.trim().charAt(0).toUpperCase() || 'U'
})

const closeMenu = (restoreFocus = false): void => {
  isOpen.value = false

  if (restoreFocus) {
    void nextTick(() => triggerRef.value?.focus())
  }
}

const handleDocumentPointerDown = (event: PointerEvent): void => {
  if (event.target instanceof Node && !rootRef.value?.contains(event.target)) {
    closeMenu()
  }
}

const handleKeydown = (event: KeyboardEvent): void => {
  if (event.key !== 'Escape' || !isOpen.value) {
    return
  }

  event.preventDefault()
  closeMenu(true)
}

const handleFocusout = (event: FocusEvent): void => {
  const nextFocusedElement = event.relatedTarget

  // 先にDOMを閉じてclickを失わせないよう、メニュー内へのフォーカス移動は同期判定して無視する。
  if (
    nextFocusedElement instanceof Node &&
    rootRef.value?.contains(nextFocusedElement)
  ) {
    return
  }

  closeMenu()
}

const handleViewportResize = (): void => {
  closeMenu()
}

const handleSignOut = async (): Promise<void> => {
  // SupabaseへのsignOutと画面遷移が重複しないよう、完了まで追加操作を受け付けない。
  if (isSigningOut.value) {
    return
  }

  isSigningOut.value = true

  try {
    const signedOut = await authStore.signOut()

    // Supabase SDKは一部の失敗でもローカルセッションを削除するため、
    // Storeが未認証ならログイン画面への遷移を止めない。
    if (!signedOut && authStore.isAuthenticated) {
      return
    }

    closeMenu()

    try {
      await router.replace(ROUTES.LOGIN)
    } catch (error) {
      console.error('[AppUserMenu] ログアウト後の画面遷移に失敗しました。', error)
      // 認証済み画面を残さないよう、Routerで遷移できない場合だけページ遷移へフォールバックする。
      window.location.replace(ROUTES.LOGIN)
    }
  } finally {
    isSigningOut.value = false
  }
}

watch(
  () => route.fullPath,
  () => closeMenu(),
)

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  window.addEventListener('resize', handleViewportResize)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  window.removeEventListener('resize', handleViewportResize)
})
</script>

<template>
  <div ref="rootRef" class="relative" @keydown="handleKeydown" @focusout="handleFocusout">
    <button
      ref="triggerRef"
      type="button"
      class="flex min-h-11 items-center gap-2 rounded-xl px-2 text-app-text transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      :aria-label="isOpen ? 'ユーザーメニューを閉じる' : 'ユーザーメニューを開く'"
      :aria-expanded="isOpen"
      aria-controls="app-user-menu"
      @click="isOpen = !isOpen"
    >
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-black text-primary"
        aria-hidden="true"
      >
        {{ initial }}
      </span>

      <span class="hidden max-w-32 truncate text-sm font-bold xl:block">
        {{ authStore.displayName }}
      </span>

      <svg
        viewBox="0 0 24 24"
        fill="none"
        class="size-4 shrink-0 text-app-muted transition"
        :class="isOpen ? 'rotate-180' : ''"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>

    <div
      v-if="isOpen"
      id="app-user-menu"
      class="absolute top-full right-0 z-50 mt-2 w-72 rounded-xl border border-slate-300 bg-app-surface p-3 shadow-lg"
    >
      <div class="min-w-0 px-2 py-1">
        <p class="truncate text-sm font-black text-app-text">
          {{ authStore.displayName }}
        </p>

        <p v-if="authStore.user?.email" class="mt-0.5 truncate text-xs text-app-muted">
          {{ authStore.user.email }}
        </p>
      </div>

      <AppAlert
        v-if="authStore.errorMessage && authStore.isAuthenticated"
        id="user-menu-sign-out-error"
        class="mt-3"
      >
        {{ authStore.errorMessage }}
      </AppAlert>

      <div class="mt-3 border-t border-app-border pt-3">
        <button
          type="button"
          class="flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-300 bg-app-surface px-3 text-sm font-bold text-slate-700 transition hover:border-red-200 hover:bg-error-light hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:cursor-not-allowed disabled:border-app-border disabled:bg-slate-100 disabled:text-app-muted disabled:hover:border-app-border"
          :disabled="isSigningOut"
          :aria-busy="isSigningOut"
          :aria-describedby="
            authStore.errorMessage && authStore.isAuthenticated
              ? 'user-menu-sign-out-error'
              : undefined
          "
          @click="handleSignOut"
        >
          {{ isSigningOut ? 'ログアウト中...' : 'ログアウト' }}
        </button>
      </div>
    </div>
  </div>
</template>
