<script setup lang="ts">
import { computed } from 'vue'
import { getThemeLabel } from '@/constants/quiz'
import type { QuizSummary } from '@/types/quiz'

const props = defineProps<{
  summary: QuizSummary
}>()

const themeText = computed(() => {
  return props.summary.themes.length === 1 ? getThemeLabel(props.summary.themes[0]) : 'すべて'
})
</script>

<template>
  <section class="app-card overflow-hidden">
    <div
      class="grid gap-7 p-5 sm:p-6 md:grid-cols-[minmax(260px,0.9fr)_1.1fr] md:items-center md:p-8"
    >
      <div class="flex justify-center">
        <div
          class="relative flex size-52 items-center justify-center"
          role="img"
          :aria-label="`正答率 ${summary.correctRate}%`"
        >
          <svg viewBox="0 0 128 128" class="size-full -rotate-90" aria-hidden="true">
            <circle
              cx="64"
              cy="64"
              r="49"
              fill="none"
              stroke="currentColor"
              stroke-width="10"
              class="text-slate-200"
            />
            <circle
              cx="64"
              cy="64"
              r="49"
              fill="none"
              stroke="currentColor"
              stroke-width="10"
              stroke-linecap="round"
              pathLength="100"
              :stroke-dasharray="`${summary.correctRate} 100`"
              class="text-primary"
            />
          </svg>

          <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
            <p class="text-sm font-bold text-app-muted">正答率</p>
            <p class="mt-1 text-5xl font-black tracking-tight text-app-text">
              {{ summary.correctRate }}<span class="text-2xl">%</span>
            </p>
          </div>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <section class="rounded-xl border border-app-border bg-slate-50 p-5">
          <h2 class="text-sm font-black text-app-muted">あなたのスコア</h2>
          <p class="mt-3 text-4xl font-black tracking-tight text-app-text">
            {{ summary.correct }}
            <span class="text-lg">/ {{ summary.total }}問 正解</span>
          </p>
        </section>

        <section class="rounded-xl border border-app-border bg-slate-50 p-5">
          <h2 class="text-sm font-black text-app-muted">復習対象</h2>
          <p class="mt-3 text-4xl font-black text-error">
            {{ summary.incorrect }}<span class="ml-1 text-lg text-app-text">問</span>
          </p>
          <p class="mt-2 text-sm leading-6 text-app-muted">
            間違えた問題を復習して理解を深めましょう。
          </p>
        </section>
      </div>
    </div>

    <div class="border-t border-app-border px-5 py-5 sm:px-6 md:px-8">
      <h2 class="text-lg font-black text-slate-900">今回の学習テーマ</h2>
      <div class="mt-4 grid gap-3 text-base font-bold text-slate-700 sm:grid-cols-2">
        <p class="flex items-start gap-2 rounded-lg bg-slate-50 px-4 py-3">
          <span aria-hidden="true">▤</span>
          <span class="min-w-0 break-words">{{ themeText }}</span>
        </p>
        <p class="rounded-lg bg-slate-50 px-4 py-3">
          <span aria-hidden="true">▥</span>
          難易度：<span class="text-app-text">{{ summary.difficultyLabel }}</span>
        </p>
      </div>
    </div>
  </section>
</template>
