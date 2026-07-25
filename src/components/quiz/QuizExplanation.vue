<script setup lang="ts">
/* 採点済み回答と同じQuestionから、選択肢本文・正解・解説をまとめて表示する。 */
import { computed } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppMarkdown from '@/components/common/AppMarkdown.vue'
import BookmarkButton from '@/components/bookmark/BookmarkButton.vue'
import QuestionDiagram from '@/components/quiz/QuestionDiagram.vue'
import { CHOICE_LABELS, getDifficultyLabel, getThemeLabel } from '@/constants/quiz'
import { useQuestionDiagram } from '@/composables/useQuestionDiagram'
import type { Question } from '@/types/question'
import type { QuizAnswer } from '@/types/quiz'

const props = defineProps<{
  question: Question
  answer: QuizAnswer
  currentNumber: number
  total: number
  isLast: boolean
}>()

const emit = defineEmits<{
  next: []
}>()

const questionId = computed(() => props.question.id)
const { questionDiagram } = useQuestionDiagram(questionId)

// 正解選択肢を除き、説明文が保存されている誤答選択肢だけを表示用に整える。
const wrongChoiceItems = computed(() => {
  return CHOICE_LABELS.map((label, index) => {
    return {
      label,
      text: props.question.wrongChoiceExplanation?.[label],
      isCorrectChoice: index === props.question.answerIndex,
    }
  }).filter((item) => {
    return !item.isCorrectChoice && item.text
  })
})
</script>

<template>
  <div class="space-y-4">
    <section class="app-card overflow-hidden">
      <!-- 状態色は結果と回答だけに使い、本文・解説の白背景を維持する。 -->
      <header
        class="flex flex-col gap-4 border-b border-app-border px-5 py-5 sm:px-6 md:flex-row md:items-center md:justify-between"
        role="status"
        aria-live="polite"
      >
        <div class="flex items-center gap-3">
          <span
            class="flex size-11 shrink-0 items-center justify-center rounded-full text-2xl font-black text-white"
            :class="props.answer.isCorrect ? 'bg-success' : 'bg-error'"
            aria-hidden="true"
          >
            {{ props.answer.isCorrect ? '✓' : '×' }}
          </span>

          <h2
            class="text-2xl font-black sm:text-3xl"
            :class="props.answer.isCorrect ? 'text-success' : 'text-error'"
          >
            {{ props.answer.isCorrect ? '正解！' : '不正解' }}
          </h2>
        </div>

        <p class="app-caption hidden sm:text-base lg:block">
          問題 {{ props.currentNumber }} / {{ props.total }}
        </p>
      </header>

      <!-- 問題文 -->
      <section class="px-5 py-5 sm:px-6 sm:py-6">
        <div class="flex flex-wrap gap-2">
          <AppBadge tone="green"> テーマ：{{ getThemeLabel(props.question.theme) }} </AppBadge>

          <AppBadge tone="orange">
            難易度：{{ getDifficultyLabel(props.question.difficulty) }}
          </AppBadge>
        </div>

        <h3 class="mt-5 text-sm font-black text-app-muted">問題文</h3>

        <p class="mt-2 text-lg font-black leading-8 tracking-normal text-slate-900 sm:text-xl">
          {{ props.question.question }}
        </p>
      </section>

      <!-- 不正解時は誤答と正答を並べ、モバイルでは読む順番のまま縦に積む。 -->
      <div
        class="grid gap-5 border-t border-app-border px-5 py-5 sm:px-6 sm:py-6"
        :class="props.answer.isCorrect ? '' : 'md:grid-cols-2'"
      >
        <section>
          <h3 class="text-base font-black text-slate-900">あなたの回答</h3>

          <p
            class="mt-3 flex items-start gap-3 rounded-xl border p-3 font-bold leading-7"
            :class="
              props.answer.isCorrect
                ? 'border-green-200 bg-success-light text-green-900'
                : 'border-red-200 bg-error-light text-red-900'
            "
          >
            <span
              class="inline-flex min-w-9 items-center justify-center rounded-lg bg-app-surface px-2 py-1"
              :class="props.answer.isCorrect ? 'text-success' : 'text-error'"
            >
              {{ CHOICE_LABELS[props.answer.selectedAnswerIndex] }}
            </span>

            <span class="min-w-0 wrap-break-word">
              {{ props.question.choices[props.answer.selectedAnswerIndex] }}
            </span>
          </p>
        </section>

        <section v-if="!props.answer.isCorrect">
          <h3 class="text-base font-black text-slate-900">正解の選択肢</h3>

          <p
            class="mt-3 flex items-start gap-3 rounded-xl border border-green-200 bg-success-light p-3 font-bold leading-7 text-green-900"
          >
            <span
              class="inline-flex min-w-9 items-center justify-center rounded-lg bg-app-surface px-2 py-1 text-success"
            >
              {{ CHOICE_LABELS[props.question.answerIndex] }}
            </span>

            <span class="min-w-0 wrap-break-word">
              {{ props.question.choices[props.question.answerIndex] }}
            </span>
          </p>
        </section>
      </div>

      <!-- 解説 -->
      <section class="border-t border-app-border px-5 py-5 sm:px-6 sm:py-6">
        <h3 class="app-section-title">解説</h3>

        <AppMarkdown class="mt-3" :content="props.question.explanation" />
      </section>

      <QuestionDiagram
        v-if="questionDiagram"
        :key="questionDiagram.imagePath"
        :diagram="questionDiagram"
      />

      <!-- 他選択肢 -->
      <section
        v-if="wrongChoiceItems.length > 0"
        class="border-t border-app-border px-5 py-5 sm:px-6 sm:py-6"
      >
        <h3 class="app-section-title">他の選択肢について</h3>

        <div class="mt-3 divide-y divide-slate-100">
          <p
            v-for="item in wrongChoiceItems"
            :key="item.label"
            class="app-body-text flex items-start gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span
              class="inline-flex min-w-9 items-center justify-center rounded-lg bg-slate-100 px-2 py-0.5 font-black text-slate-700"
            >
              {{ item.label }}
            </span>

            <span class="min-w-0 wrap-break-word">{{ item.text }}</span>
          </p>
        </div>
      </section>
    </section>

    <!-- 不正解時の復習機能通知 -->
    <div
      v-if="!props.answer.isCorrect"
      class="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        class="size-5 shrink-0 text-warning"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v12" />
        <path d="m8 11 4 4 4-4" />
        <path d="M5 21h14" />
      </svg>

      この問題は「今日間違えた問題」に追加されます。
    </div>

    <!-- 下部操作 -->
    <div class="flex flex-col gap-3 pt-2 sm:flex-row sm:justify-end">
      <BookmarkButton :question-id="props.question.id" size="lg" class="hidden lg:inline-flex" />

      <AppButton size="lg" class="w-full sm:w-auto sm:min-w-52" @click="emit('next')">
        {{ props.isLast ? '結果を見る' : '次の問題へ' }}
        <span aria-hidden="true">→</span>
      </AppButton>
    </div>
  </div>
</template>
