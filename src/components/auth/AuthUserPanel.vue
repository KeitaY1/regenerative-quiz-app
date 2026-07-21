<script setup lang="ts">
/* 認証ユーザー情報とログアウト操作を、PCサイドバーとモバイルドロワーで共有する。 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { ROUTES } from '@/router'
import { useAuthStore } from '@/stores/authStore'

withDefaults(
  defineProps<{
    compact?: boolean
  }>(),
  {
    compact: false,
  },
)

const emit = defineEmits<{
  signedOut: []
}>()

const router = useRouter()
const authStore = useAuthStore()

const initial = computed(() => {
  return authStore.displayName.trim().charAt(0).toUpperCase() || 'U'
})

const handleSignOut = async (): Promise<void> => {
  // Supabaseのローカルセッション終了後だけ、メニューを閉じてログイン画面へ置き換える。
  const signedOut = await authStore.signOut()

  if (!signedOut) return

  emit('signedOut')
  await router.replace(ROUTES.LOGIN)
}
</script>

<template>
  <div class="rounded-xl border border-app-border bg-slate-50 p-3">
    <div class="flex min-w-0 items-center gap-3">
      <div
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-black text-primary"
        aria-hidden="true"
      >
        {{ initial }}
      </div>

      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-black text-app-text">
          {{ authStore.displayName }}
        </p>

        <p
          v-if="!compact && authStore.user?.email"
          class="mt-0.5 truncate text-xs font-medium text-app-muted"
        >
          {{ authStore.user.email }}
        </p>
      </div>
    </div>

    <button
      type="button"
      class="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-app-border bg-app-surface px-3 text-sm font-bold text-slate-700 transition hover:border-red-200 hover:bg-error-light hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-app-muted disabled:hover:border-app-border"
      :disabled="authStore.isLoading"
      @click="handleSignOut"
    >
      ログアウト
    </button>
  </div>
</template>
