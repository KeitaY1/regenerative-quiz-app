<script setup lang="ts">
import type { QuizAnswer } from '@/types/quiz'

defineProps<{
  answers: QuizAnswer[]
  total: number
}>()
</script>

<template>
  <section class="app-card p-5 sm:p-6">
    <h2 class="text-lg font-black text-slate-900">正答状況</h2>
    <div class="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10 sm:gap-3">
      <div
        v-for="n in total"
        :key="n"
        class="rounded-xl border border-slate-200 bg-white px-2 py-3 text-center"
      >
        <p class="text-sm font-black text-slate-700">{{ n }}</p>
        <template v-if="answers[n - 1]">
          <div
            class="mx-auto mt-2 flex size-8 items-center justify-center rounded-full text-base font-black text-white"
            :class="answers[n - 1].isCorrect ? 'bg-success' : 'bg-error'"
            aria-hidden="true"
          >
            {{ answers[n - 1].isCorrect ? '✓' : '×' }}
          </div>
          <p
            class="mt-1.5 text-xs font-black"
            :class="answers[n - 1].isCorrect ? 'text-success' : 'text-error'"
          >
            {{ answers[n - 1].isCorrect ? '正解' : '不正解' }}
          </p>
        </template>
      </div>
    </div>
  </section>
</template>
