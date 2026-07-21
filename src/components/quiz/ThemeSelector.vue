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
        class="rounded-xl border bg-app-surface p-4 text-left transition hover:border-teal-200 hover:bg-primary-light/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        :class="
          model === option.value
            ? 'border-primary bg-primary-light/50 ring-2 ring-teal-100'
            : 'border-app-border'
        "
        @click="model = option.value"
      >
        <p class="font-black text-app-text">{{ option.label }}</p>
        <p class="mt-1 text-sm leading-6 text-app-muted">{{ option.description }}</p>
      </button>
    </div>
  </section>
</template>
