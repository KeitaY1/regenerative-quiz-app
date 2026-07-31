<script setup lang="ts">
/*
 * 未ログイン時の制限ナビゲーションを、PCヘッダーとモバイル下部で共通表示する。
 * 遷移機能を持たないbuttonを使い、説明を読むフォーカスだけを許可する。
 */
import { useId } from 'vue'
import AppNavigationIcon from '@/components/layout/AppNavigationIcon.vue'
import type { NavigationItem } from '@/components/layout/navigation'

const props = defineProps<{
  item: NavigationItem
  placement: 'top' | 'bottom'
}>()

const tooltipId = `restricted-navigation-${useId()}`
</script>

<template>
  <button
    type="button"
    class="group relative flex text-app-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
    :class="
      props.placement === 'top'
        ? 'min-h-11 items-center gap-2 px-3 text-sm font-bold xl:px-4 xl:text-base'
        : 'h-full w-full min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-bold sm:text-xs'
    "
    aria-disabled="true"
    :aria-describedby="tooltipId"
  >
    <span class="relative">
      <AppNavigationIcon
        :icon="props.item.icon"
        :class="props.placement === 'top' ? 'size-5' : 'size-6'"
      />

      <svg
        viewBox="0 0 24 24"
        fill="none"
        class="absolute -right-2 -bottom-1 size-3.5 rounded-full bg-app-surface"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="10" width="14" height="10" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </svg>
    </span>

    <span :class="props.placement === 'bottom' ? 'max-w-full truncate' : ''">
      {{ props.placement === 'bottom' ? props.item.mobileLabel : props.item.label }}
    </span>

    <span
      :id="tooltipId"
      role="tooltip"
      class="pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      :class="props.placement === 'top' ? 'top-full mt-2' : 'bottom-full mb-2'"
    >
      利用するにはログインが必要です
    </span>
  </button>
</template>
