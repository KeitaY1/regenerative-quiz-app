<script setup lang="ts">
/* 問題IDのブックマーク状態をStoreから購読し、楽観的な登録・解除を起動する共通ボタン。 */
import { computed } from 'vue'
import { useBookmarkStore } from '@/stores/bookmarkStore'

const props = withDefaults(
  defineProps<{
    questionId: number
    size?: 'sm' | 'md' | 'lg'
    iconOnly?: boolean
  }>(),
  {
    size: 'md',
    iconOnly: false,
  },
)

const bookmarkStore = useBookmarkStore()

// 同じ問題IDを表示する別画面のボタンも、Store更新に追従して状態が揃う。
const isBookmarked = computed(() => {
  return bookmarkStore.isBookmarked(props.questionId)
})

const sizeClass = computed(() => {
  if (props.iconOnly) {
    return 'size-11 p-0'
  }

  return {
    sm: 'min-h-9 px-3 text-sm',
    md: 'min-h-11 px-4 text-sm md:text-base',
    lg: 'min-h-14 px-5 text-base',
  }[props.size]
})

const toggleBookmark = (): void => {
  bookmarkStore.toggle(props.questionId)
}
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center justify-center gap-2 rounded-xl border font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:translate-y-px"
    :class="[
      sizeClass,
      isBookmarked
        ? 'border-primary bg-primary-light text-primary hover:bg-teal-200'
        : 'border-slate-300 bg-app-surface text-primary hover:border-slate-400 hover:bg-primary-light focus-visible:border-primary',
    ]"
    :aria-pressed="isBookmarked"
    :aria-label="
      props.iconOnly ? (isBookmarked ? 'ブックマークを解除' : 'ブックマークに追加') : undefined
    "
    @click="toggleBookmark"
  >
    <svg
      viewBox="0 0 24 24"
      :class="props.iconOnly ? 'size-5' : 'size-4'"
      :fill="isBookmarked ? 'currentColor' : 'none'"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
    </svg>

    <span v-if="!props.iconOnly">
      {{ isBookmarked ? 'ブックマーク済み' : 'ブックマークに追加' }}
    </span>
  </button>
</template>
