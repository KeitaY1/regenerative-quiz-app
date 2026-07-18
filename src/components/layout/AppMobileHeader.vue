<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ROUTES } from '@/router'

defineEmits<{
  openMenu: []
}>()
</script>

<template>
  <!--
    モバイル専用ヘッダー。
    lg以上では非表示になります。
  -->
  <header
    class="fixed inset-x-0 top-0 z-40 flex h-16 items-center border-b border-slate-200 bg-white/95 px-4 shadow-sm backdrop-blur lg:hidden"
  >
    <!-- ハンバーガーボタン -->
    <button
      type="button"
      class="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
      aria-label="メニューを開く"
      aria-haspopup="dialog"
      @click="$emit('openMenu')"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        class="size-6"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M4 6h16" />
        <path d="M4 12h16" />
        <path d="M4 18h16" />
      </svg>
    </button>

    <!-- アプリロゴ・名称 -->
    <RouterLink
      :to="ROUTES.QUIZ_START"
      class="ml-2 flex min-w-0 items-center gap-2.5 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
      aria-label="再生医療クイズのクイズ開始画面へ移動"
    >
      <div
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          class="size-6"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path
            d="M12 21c4.5-2.6 7-6.2 7-10.2C19 6.5 15.9 3 12 3S5 6.5 5 10.8C5 14.8 7.5 18.4 12 21Z"
          />
          <path d="M8.5 12.5c2.8 0 5-2.2 5-5" />
          <path d="M10 16c0-3.2 2.4-5.8 5.5-6.3" />
          <circle
            cx="9"
            cy="9"
            r="1"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      </div>

      <span
        class="truncate text-base font-black text-emerald-800 sm:text-lg"
      >
        再生医療クイズ
      </span>
    </RouterLink>
  </header>
</template>
