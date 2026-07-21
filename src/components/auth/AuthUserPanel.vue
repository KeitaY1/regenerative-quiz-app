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
  return (
    authStore.displayName
      .trim()
      .charAt(0)
      .toUpperCase()
    || 'U'
  )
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
  <div
    class="rounded-xl border border-slate-200 bg-slate-50 p-3"
  >
    <div class="flex min-w-0 items-center gap-3">
      <div
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-black text-emerald-800"
        aria-hidden="true"
      >
        {{ initial }}
      </div>

      <div class="min-w-0 flex-1">
        <p
          class="truncate text-sm font-black text-slate-900"
        >
          {{ authStore.displayName }}
        </p>

        <p
          v-if="!compact && authStore.user?.email"
          class="mt-0.5 truncate text-xs font-medium text-slate-500"
        >
          {{ authStore.user.email }}
        </p>
      </div>
    </div>

    <button
      type="button"
      class="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
      :disabled="authStore.isLoading"
      @click="handleSignOut"
    >
      ログアウト
    </button>
  </div>
</template>
