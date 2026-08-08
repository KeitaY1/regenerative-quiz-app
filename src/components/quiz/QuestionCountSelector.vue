<script setup lang="ts">
import { QUESTION_COUNT_OPTIONS } from '@/constants/quiz'

const model = defineModel<number>({ required: true })
</script>

<template>
  <section>
    <legend
      for="question-count"
      class="block text-lg font-black text-slate-900 quiz-section-heading"
    >
      出題数
    </legend>

    <div class="relative mt-4">
      <select
        id="question-count"
        v-model.number="model"
        class="app-select px-4 py-4 pr-12 text-base font-bold"
      >
        <option v-for="count in QUESTION_COUNT_OPTIONS" :key="count" :value="count">
          {{ count }}問
        </option>
      </select>

      <div
        class="pointer-events-none absolute inset-y-0 right-4 flex items-center text-app-muted"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          class="size-5"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </div>
  </section>
</template>
