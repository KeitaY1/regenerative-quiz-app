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
  <div class="space-y-6">
    <div class="grid gap-6 md:grid-cols-2">
      <section class="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h2 class="text-xl font-black text-slate-900">あなたのスコア</h2>
        <p class="mt-8 text-center text-6xl font-black tracking-tight text-emerald-700">
          {{ summary.correct }}
          <span class="text-2xl text-slate-900">/ {{ summary.total }}問 正解</span>
        </p>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h2 class="text-xl font-black text-slate-900">正答率</h2>
        <p class="mt-8 text-center text-6xl font-black tracking-tight text-emerald-700">
          {{ summary.correctRate }}%
        </p>
      </section>
    </div>

    <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 class="text-xl font-black text-slate-900">今回の学習テーマ</h2>
      <div class="mt-5 grid gap-4 md:grid-cols-[1fr_260px] md:items-center">
        <div class="space-y-3 text-base font-bold text-slate-700">
          <p>▤　{{ themeText }}</p>
          <p>
            ▥　難易度：<span class="text-orange-600">{{ summary.difficultyLabel }}</span>
          </p>
        </div>
        <div class="border-t border-slate-200 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <p class="font-black text-slate-900">復習対象</p>
          <p class="mt-2 text-5xl font-black text-rose-600">
            {{ summary.incorrect }}<span class="ml-1 text-lg text-slate-900">問</span>
          </p>
          <p class="mt-2 text-sm leading-6 text-slate-600">
            間違えた問題を復習して理解を深めましょう。
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
