<script setup lang="ts">
/* History Storeがサーバーから取得した、認証ユーザーの今週の回答数を表示する共通カード。 */
import { computed, onMounted } from 'vue'
import { useHistoryStore } from '@/stores/historyStore'

/**
 * 既存Viewがcountを渡しているため、
 * 移行期間中の互換性目的でpropsを残しています。
 *
 * 表示値はSupabaseから取得したStore値を使用します。
 */
withDefaults(
  defineProps<{
    count?: number
  }>(),
  {
    count: 0,
  },
)

const historyStore = useHistoryStore()

const displayedCount = computed(() => {
  return historyStore.weeklyAnswerCount
})

onMounted(() => {
  // 複数画面に配置されてもStore側の取得済み判定・共有PromiseでAPI重複を避ける。
  void historyStore.ensureLoaded().catch(() => {
    // StoreのerrorMessageへ保存されます。
  })
})
</script>

<template>
  <section
    class="flex min-w-67.5 items-center gap-4 self-start rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-sm"
    aria-label="今週の回答数"
  >
    <div
      class="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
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
      <p class="text-sm font-bold text-slate-500">今週の回答数</p>

      <div class="mt-0.5 flex items-baseline gap-1.5">
        <strong
          class="text-xl font-black leading-none tracking-tight text-emerald-600"
        >
          {{ displayedCount.toLocaleString('ja-JP') }}
        </strong>

        <span class="text-base font-bold leading-none text-slate-900">
          問
        </span>
      </div>
    </div>
  </section>
</template>
