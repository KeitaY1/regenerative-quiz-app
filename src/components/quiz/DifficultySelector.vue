<script setup lang="ts">
import { DIFFICULTY_FILTER_OPTIONS } from '@/constants/quiz'
import type { DifficultyFilter } from '@/types/quiz'

const model = defineModel<DifficultyFilter>({ required: true })
</script>

<template>
  <section>
    <label
      for="difficulty"
      class="block text-lg font-black text-slate-900"
    >
      難易度
    </label>

    <div class="relative mt-4">
      <select
        id="difficulty"
        v-model="model"
        class="w-full appearance-none rounded-2xl border border-slate-200 bg-white px-4 py-4 pr-12 text-base font-bold text-slate-900 shadow-sm outline-none transition hover:border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
      >
        <option
          v-for="option in DIFFICULTY_FILTER_OPTIONS"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>

      <div
        class="pointer-events-none absolute inset-y-0 right-4 flex items-center text-slate-500"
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

    <p class="mt-2 text-sm leading-6 text-slate-500">
      {{
        DIFFICULTY_FILTER_OPTIONS.find(
          (option) => option.value === model,
        )?.description
      }}
    </p>
  </section>
</template>
