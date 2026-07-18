<script setup lang="ts">
import { computed } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppProgressBar from '@/components/common/AppProgressBar.vue'
import { getDifficultyLabel, getThemeLabel } from '@/constants/quiz'
import type { Question } from '@/types/question'

const props = defineProps<{
  question: Question
  currentNumber: number
  total: number
}>()

const progressPercent = computed(() => {
  if (props.total === 0) {
    return 0
  }

  return Math.round((props.currentNumber / props.total) * 100)
})
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <!-- 進捗情報 -->
    <div class="border-b border-slate-100 px-6 py-5">
      <div class="grid items-center gap-4 md:grid-cols-[100px_1fr_70px]">
        <p class="font-black text-slate-900">問題 {{ props.currentNumber }} / {{ props.total }}</p>

        <AppProgressBar :value="props.currentNumber" :max="props.total" />

        <p class="text-right text-sm font-black text-slate-500">{{ progressPercent }}%</p>
      </div>

      <div class="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-wrap gap-3">
          <AppBadge tone="green"> テーマ：{{ getThemeLabel(props.question.theme) }} </AppBadge>

          <AppBadge tone="orange">
            難易度：{{ getDifficultyLabel(props.question.difficulty) }}
          </AppBadge>
        </div>

        <slot name="bookmark" />
      </div>
    </div>

    <!-- 問題本文 -->
    <div class="p-6">
      <h2 class="text-xl font-black leading-9 tracking-normal text-slate-900 md:text-2xl">
        {{ props.question.question }}
      </h2>

      <slot />
    </div>
  </section>
</template>
