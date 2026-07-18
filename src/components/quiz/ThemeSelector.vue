<script setup lang="ts">
import { THEME_OPTIONS } from '@/constants/quiz'
import type { QuizTheme } from '@/types/question'

const model = defineModel<QuizTheme | 'all'>({ required: true })
</script>

<template>
  <section>
    <h2 class="text-lg font-black text-slate-900">学習テーマ</h2>
    <div class="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <button
        v-for="option in THEME_OPTIONS"
        :key="option.value"
        type="button"
        class="rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/40"
        :class="
          model === option.value ? 'border-emerald-600 ring-2 ring-emerald-100' : 'border-slate-200'
        "
        @click="model = option.value"
      >
        <p class="font-black text-slate-900">{{ option.label }}</p>
        <p class="mt-1 text-sm leading-6 text-slate-500">{{ option.description }}</p>
      </button>
    </div>
  </section>
</template>
