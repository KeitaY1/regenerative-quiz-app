<script setup lang="ts">
/* History Storeがサーバーから取得した、認証ユーザーの今週の通常クイズ回答数を表示する共通カード。 */
import { computed, onMounted } from 'vue'
import { useHistoryStore } from '@/stores/historyStore'

const historyStore = useHistoryStore()

const isLoading = computed(() => {
  return (
    historyStore.weeklyAnswerCountStatus === 'idle' ||
    historyStore.weeklyAnswerCountStatus === 'loading'
  )
})

const loadWeeklyAnswerCount = (force = false): void => {
  const request = force
    ? historyStore.reloadWeeklyAnswerCount(true)
    : historyStore.ensureWeeklyAnswerCountLoaded()

  void request.catch(() => {
    // 未処理Promiseを残さず、利用者向けエラーは週間件数専用の状態へ集約する。
  })
}

onMounted(() => {
  // 複数画面に配置されてもStore側の取得済み判定・共有PromiseでAPI重複を避ける。
  loadWeeklyAnswerCount()
})
</script>

<template>
  <section
    class="app-card flex min-w-67.5 items-center gap-4 self-start px-6 py-4"
    aria-label="今週の通常クイズ回答数"
    :aria-busy="isLoading || undefined"
  >
    <div
      class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        class="size-6"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M4 19V14" />
        <path d="M9 19V10" />
        <path d="M14 19V7" />
        <path d="M19 19V4" />
        <path d="M3 19H21" />
      </svg>
    </div>

    <div class="min-w-0">
      <p class="text-sm font-bold text-app-muted">今週の通常クイズ回答数</p>

      <div class="mt-0.5 flex min-h-6 items-center" aria-live="polite">
        <div
          v-if="
            historyStore.weeklyAnswerCountStatus === 'success' &&
            historyStore.weeklyAnswerCount !== null
          "
          class="flex items-baseline gap-1.5"
        >
          <strong class="text-xl font-black leading-none tracking-tight text-primary">
            {{ historyStore.weeklyAnswerCount.toLocaleString('ja-JP') }}
          </strong>

          <span class="text-base font-bold leading-none text-app-text"> 問 </span>
        </div>

        <div
          v-else-if="historyStore.weeklyAnswerCountStatus === 'error'"
          class="flex items-center gap-2"
        >
          <span class="text-xs font-bold text-error">
            {{ historyStore.weeklyAnswerCountErrorMessage }}
          </span>
          <button
            type="button"
            class="shrink-0 rounded text-xs font-bold text-primary underline decoration-primary/40 underline-offset-2 hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            @click="loadWeeklyAnswerCount(true)"
          >
            再読み込み
          </button>
        </div>

        <div v-else role="status">
          <span class="sr-only">今週の通常クイズ回答数を読み込んでいます</span>
          <span
            class="block h-5 w-20 animate-pulse rounded-md bg-slate-200 motion-reduce:animate-none"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  </section>
</template>
