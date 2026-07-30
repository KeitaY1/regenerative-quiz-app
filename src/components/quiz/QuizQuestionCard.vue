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
  <section class="app-card overflow-hidden">
    <!-- 進捗情報 -->
    <div class="border-b border-slate-300 px-4 py-4 sm:px-6 sm:py-5">
      <div class="flex items-center justify-end gap-4 lg:justify-between">
        <p class="hidden text-sm font-black text-slate-800 sm:text-base lg:block">
          問題 {{ props.currentNumber }} / {{ props.total }}
        </p>

        <p class="text-sm font-bold text-app-muted">{{ progressPercent }}%</p>
      </div>

      <div class="mt-3">
        <AppProgressBar :value="props.currentNumber" :max="props.total" />
      </div>

      <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-wrap gap-3">
          <AppBadge tone="green"> テーマ：{{ getThemeLabel(props.question.theme) }} </AppBadge>

          <AppBadge tone="orange">
            難易度：{{ getDifficultyLabel(props.question.difficulty) }}
          </AppBadge>
        </div>

        <div class="hidden lg:block">
          <slot name="bookmark" />
        </div>
      </div>
    </div>

    <!-- 問題本文 -->
    <div class="p-4 sm:p-6">
      <h2
        class="text-lg font-black leading-8 tracking-normal text-slate-900 sm:text-xl sm:leading-9 md:text-2xl"
      >
        {{ props.question.question }}
      </h2>

      <slot />
    </div>
  </section>
</template>
