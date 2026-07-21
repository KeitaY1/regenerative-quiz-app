<script setup lang="ts">
import { THEME_OPTIONS } from '@/constants/quiz'
import type { QuizTheme } from '@/types/question'

const model = defineModel<QuizTheme | 'all'>({ required: true })
</script>

<template>
  <fieldset>
    <legend class="text-lg font-black text-slate-900">学習テーマ</legend>
    <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <button
        v-for="option in THEME_OPTIONS"
        :key="option.value"
        type="button"
        class="rounded-xl border bg-app-surface p-4 text-left transition hover:border-teal-200 hover:bg-primary-light/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        :class="
          model === option.value
            ? 'border-primary bg-primary-light/60 shadow-sm'
            : 'border-app-border'
        "
        :aria-pressed="model === option.value"
        @click="model = option.value"
      >
        <div class="flex items-start justify-between gap-3">
          <p class="font-black text-app-text">{{ option.label }}</p>

          <span
            class="flex size-5 shrink-0 items-center justify-center rounded-full border text-xs font-black"
            :class="
              model === option.value
                ? 'border-primary bg-primary text-white'
                : 'border-slate-300 bg-white text-transparent'
            "
            aria-hidden="true"
          >
            ✓
          </span>
        </div>

        <p class="mt-1 text-sm leading-6 text-app-muted">{{ option.description }}</p>
      </button>
    </div>
  </fieldset>
</template>
