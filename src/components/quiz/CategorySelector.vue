<script setup lang="ts">
import { CATEGORY_OPTIONS } from '@/constants/quiz'
import { useQuizStore } from '@/stores/quizStore'
import type { QuestionCategory } from '@/types/question'
import { computed } from 'vue'

const quizStore = useQuizStore()

const model = defineModel<QuestionCategory | 'all'>({ required: true })

const isLoading = computed(() => {
  return !quizStore.areQuestionsLoaded
})

const getQuestionCount = (category: QuestionCategory | 'all') => {
  if (category === 'all') {
    return quizStore.allQuestions.length
  }

  return quizStore.allQuestions.filter((question) => question.category === category).length
}
</script>

<template>
  <fieldset>
    <legend class="text-lg font-black text-slate-900 quiz-section-heading">学習カテゴリ</legend>
    <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <button
        v-for="option in CATEGORY_OPTIONS"
        :key="option.value"
        type="button"
        class="rounded-xl border bg-app-surface p-4 text-left transition focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        :class="
          model === option.value
            ? 'border-primary bg-primary-light/60 shadow-sm hover:border-primary'
            : 'border-slate-300 hover:border-slate-400 hover:bg-primary-light/40'
        "
        :aria-pressed="model === option.value"
        :aria-busy="isLoading || undefined"
        @click="model = option.value"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <p class="font-black text-app-text">
              {{ option.label }}
            </p>

            <!-- 問題数表示用の領域を固定 -->
            <div class="flex h-5 w-10 items-center">
              <span
                v-if="!isLoading"
                class="text-sm font-normal leading-5 text-app-muted"
                aria-live="polite"
              >
                {{ getQuestionCount(option.value) }}問
              </span>

              <template v-else>
                <span class="sr-only">各カテゴリの問題数を読み込んでいます</span>
                <span
                  class="h-4 w-8 animate-pulse rounded bg-slate-200 motion-reduce:animate-none"
                  aria-hidden="true"
                />
              </template>
            </div>
          </div>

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

        <p class="app-caption mt-1">{{ option.description }}</p>
      </button>
    </div>
  </fieldset>
</template>
