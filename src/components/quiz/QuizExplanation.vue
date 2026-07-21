<script setup lang="ts">
/* 採点済み回答と同じQuestionから、選択肢本文・正解・解説をまとめて表示する。 */
import { computed } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import BookmarkButton from '@/components/bookmark/BookmarkButton.vue'
import { CHOICE_LABELS, getDifficultyLabel, getThemeLabel } from '@/constants/quiz'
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
  <div class="space-y-5">
    <!-- 正解・不正解ヘッダー -->
    <section
      class="flex flex-col gap-4 rounded-2xl border px-5 py-4 shadow-sm md:flex-row md:items-center md:justify-between"
      :class="
        props.answer.isCorrect
          ? 'border-green-200 bg-success-light'
          : 'border-red-200 bg-error-light'
      "
    >
      <div class="flex flex-wrap items-center gap-4">
        <p
          class="text-2xl font-black"
          :class="props.answer.isCorrect ? 'text-green-800' : 'text-error'"
        >
          問題 {{ props.currentNumber }} / {{ props.total }}
        </p>

        <AppBadge tone="green"> テーマ：{{ getThemeLabel(props.question.theme) }} </AppBadge>

        <AppBadge tone="orange">
          難易度：{{ getDifficultyLabel(props.question.difficulty) }}
        </AppBadge>
      </div>

      <div class="flex items-center gap-3">
        <span
          class="flex size-11 items-center justify-center rounded-full text-2xl font-black text-white"
          :class="props.answer.isCorrect ? 'bg-success' : 'bg-error'"
        >
          {{ props.answer.isCorrect ? '✓' : '×' }}
        </span>

        <h2
          class="text-3xl font-black md:text-4xl"
          :class="props.answer.isCorrect ? 'text-success' : 'text-error'"
        >
          {{ props.answer.isCorrect ? '正解！' : '不正解' }}
        </h2>
      </div>
    </section>

    <!-- 問題文 -->
    <section class="app-card p-5">
      <h3 class="text-lg font-black text-slate-900">問題文</h3>

      <p class="mt-3 leading-8 tracking-normal text-slate-800">
        {{ props.question.question }}
      </p>
    </section>

    <!-- ユーザーの回答 -->
    <section class="app-card p-5">
      <h3 class="text-lg font-black text-slate-900">あなたの回答</h3>

      <p
        class="mt-3 flex items-start gap-3 rounded-xl p-3 font-bold leading-7 ring-1"
        :class="
          props.answer.isCorrect
            ? 'bg-success-light text-green-900 ring-green-200'
            : 'bg-error-light text-red-900 ring-red-200'
        "
      >
        <span
          class="inline-flex min-w-9 items-center justify-center rounded-lg bg-app-surface px-2 py-1 text-primary"
        >
          {{ CHOICE_LABELS[props.answer.selectedAnswerIndex] }}
        </span>

        <span>
          {{ props.question.choices[props.answer.selectedAnswerIndex] }}
        </span>
      </p>
    </section>

    <!-- 不正解時の正解 -->
    <section v-if="!props.answer.isCorrect" class="app-card p-5">
      <h3 class="text-lg font-black text-slate-900">正解の選択肢</h3>

      <p
        class="mt-3 flex items-start gap-3 rounded-xl bg-success-light p-3 font-bold leading-7 text-green-900 ring-1 ring-green-200"
      >
        <span
          class="inline-flex min-w-9 items-center justify-center rounded-lg bg-app-surface px-2 py-1 text-primary"
        >
          {{ CHOICE_LABELS[props.question.answerIndex] }}
        </span>

        <span>
          {{ props.question.choices[props.question.answerIndex] }}
        </span>
      </p>
    </section>

    <!-- 解説 -->
    <section class="app-card p-5">
      <h3 class="text-lg font-black text-slate-900">解説</h3>

      <p class="mt-3 leading-8 tracking-normal text-slate-800">
        {{ props.question.explanation }}
      </p>
    </section>

    <!-- 他選択肢 -->
    <section v-if="wrongChoiceItems.length > 0" class="app-card p-5">
      <h3 class="text-lg font-black text-slate-900">他の選択肢について</h3>

      <div class="mt-4 space-y-3">
        <p
          v-for="item in wrongChoiceItems"
          :key="item.label"
          class="flex items-start gap-3 leading-8 text-slate-700"
        >
          <span
            class="inline-flex min-w-9 items-center justify-center rounded-lg bg-primary-light px-2 py-0.5 font-black text-primary"
          >
            {{ item.label }}
          </span>

          <span>{{ item.text }}</span>
        </p>
      </div>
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
    <div class="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
      <BookmarkButton :question-id="props.question.id" size="lg" />

      <AppButton size="lg" @click="emit('next')">
        {{ props.isLast ? '結果を見る' : '次の問題へ' }}
        <span aria-hidden="true">→</span>
      </AppButton>
    </div>
  </div>
</template>
