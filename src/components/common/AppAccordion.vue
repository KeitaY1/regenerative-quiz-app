<script setup lang="ts">
/*
 * 開閉状態を親へ公開し、複数パネルの独立開閉や問題変更時の一括リセットを可能にする。
 * native buttonと関連付けたregionにより、視覚表示と支援技術へ同じ開閉状態を伝える。
 */
import { computed } from 'vue'

const props = defineProps<{
  label: string
  controlId: string
}>()

const isOpen = defineModel<boolean>('open', {
  default: false,
})

// トリガーとパネルを一意なIDで相互参照し、aria-controlsとaria-labelledbyを成立させる。
const triggerId = computed(() => `${props.controlId}-trigger`)
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-slate-300 bg-app-surface">
    <button
      :id="triggerId"
      type="button"
      class="flex min-h-12 w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm font-semibold text-app-text transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:text-base"
      :aria-expanded="isOpen"
      :aria-controls="props.controlId"
      @click="isOpen = !isOpen"
    >
      <span>{{ props.label }}</span>

      <svg
        viewBox="0 0 24 24"
        fill="none"
        class="size-5 shrink-0 text-app-muted transition-transform"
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
      :id="props.controlId"
      role="region"
      :aria-labelledby="triggerId"
      class="border-t border-app-border px-4 py-4 sm:px-5"
    >
      <slot />
    </div>
  </div>
</template>
