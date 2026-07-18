<script setup lang="ts">
import type { QuizAnswer } from '@/types/quiz'

defineProps<{
  answers: QuizAnswer[]
  total: number
}>()
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <h2 class="text-xl font-black text-slate-900">正答状況</h2>
    <div class="mt-5 grid grid-cols-5 gap-3 md:grid-cols-10">
      <div
        v-for="n in total"
        :key="n"
        class="rounded-xl border border-slate-200 bg-white p-4 text-center"
      >
        <p class="font-black text-slate-900">{{ n }}</p>
        <template v-if="answers[n - 1]">
          <div
            class="mx-auto mt-3 flex h-11 w-11 items-center justify-center rounded-full text-2xl font-black text-white"
            :class="answers[n - 1].isCorrect ? 'bg-emerald-700' : 'bg-rose-600'"
          >
            {{ answers[n - 1].isCorrect ? '✓' : '×' }}
          </div>
          <p
            class="mt-2 text-sm font-black"
            :class="answers[n - 1].isCorrect ? 'text-emerald-700' : 'text-rose-600'"
          >
            {{ answers[n - 1].isCorrect ? '正解' : '不正解' }}
          </p>
        </template>
      </div>
    </div>
  </section>
</template>
