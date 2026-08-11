<script setup lang="ts">
import { computed, ref } from 'vue'
import AppAccordion from '@/components/common/AppAccordion.vue'
import AppMarkdown from '@/components/common/AppMarkdown.vue'
import QuestionDiagram from '@/components/quiz/QuestionDiagram.vue'
import { CHOICE_LABELS, CATEGORY_LABELS } from '@/constants/quiz'
import { useQuestionDiagram } from '@/composables/useQuestionDiagram'
import {
  createDisplayChoices,
  createDisplayWrongChoiceExplanations,
  resolveDisplayChoice,
} from '@/services/quiz/choiceOrderService'
import { formatKeyTermLabel } from '@/services/quiz/questionKeyTermService'
import type { ConfirmationTestResultQuestion } from '@/types/confirmationTest'
import type { ChoiceOrderVersion } from '@/types/quiz'

const props = defineProps<{
  attemptId: string
  choiceOrderVersion: ChoiceOrderVersion
  question: ConfirmationTestResultQuestion
}>()

const isDiagramOpen = ref(false)
const areWrongChoicesOpen = ref(false)
const hasDiagramError = ref(false)
const displayChoices = computed(() =>
  createDisplayChoices({
    attemptId: props.attemptId,
    questionIdentity: `${props.question.id}:${props.question.revisionId}`,
    choices: props.question.choices,
    choiceOrderVersion: props.choiceOrderVersion,
  }),
)
const selectedChoice = computed(() =>
  resolveDisplayChoice(displayChoices.value, props.question.selectedAnswerIndex),
)
const correctChoice = computed(() =>
  resolveDisplayChoice(displayChoices.value, props.question.answerIndex),
)
const isCorrect = computed(() => props.question.selectedAnswerIndex === props.question.answerIndex)
const wrongChoiceItems = computed(() =>
  createDisplayWrongChoiceExplanations(
    displayChoices.value,
    props.question.answerIndex,
    props.question.wrongChoiceExplanation,
  ),
)
const { questionDiagram } = useQuestionDiagram(() => ({
  category: props.question.category,
  sourceId: props.question.sourceId,
}))
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center gap-2">
      <span class="rounded-lg bg-slate-100 px-3 py-1 text-sm font-bold text-slate-700">
        {{ CATEGORY_LABELS[props.question.category] }}
      </span>
      <strong :class="isCorrect ? 'text-success' : 'text-error'">
        {{ isCorrect ? '正解' : '不正解' }}
      </strong>
    </div>

    <p class="text-base font-black leading-7 text-app-text sm:text-lg">
      {{ props.question.question }}
    </p>

    <div class="grid gap-3 md:grid-cols-2">
      <div
        class="rounded-xl border p-4"
        :class="isCorrect ? 'border-green-200 bg-success-light' : 'border-red-200 bg-error-light'"
      >
        <p class="text-xs font-bold text-app-muted">あなたの回答</p>
        <p class="mt-2 font-bold leading-6">
          {{ selectedChoice ? CHOICE_LABELS[selectedChoice.displayIndex] : '—' }}.
          {{ selectedChoice?.choice.text ?? '回答なし' }}
        </p>
      </div>
      <div class="rounded-xl border border-green-200 bg-success-light p-4">
        <p class="text-xs font-bold text-app-muted">正解</p>
        <p class="mt-2 font-bold leading-6">
          {{ correctChoice ? CHOICE_LABELS[correctChoice.displayIndex] : '—' }}.
          {{ correctChoice?.choice.text ?? '表示できません' }}
        </p>
      </div>
    </div>

    <section>
      <h4 class="font-black text-app-text">解説</h4>
      <AppMarkdown class="mt-2" :content="props.question.explanation" />
    </section>

    <section v-if="props.question.keyTerms.length">
      <h4 class="font-black text-app-text">キーワード</h4>
      <dl class="mt-2 divide-y divide-app-border rounded-xl border border-app-border px-4">
        <div v-for="term in props.question.keyTerms" :key="term.term" class="py-3">
          <dt class="font-bold">{{ formatKeyTermLabel(term) }}</dt>
          <dd class="mt-1 text-sm leading-6 text-app-muted">{{ term.description }}</dd>
        </div>
      </dl>
    </section>

    <div class="space-y-3">
      <AppAccordion
        v-if="!hasDiagramError"
        v-model:open="isDiagramOpen"
        label="図解を見る"
        :control-id="`confirmation-diagram-${props.question.order}`"
      >
        <QuestionDiagram :diagram="questionDiagram" embedded @error="hasDiagramError = true" />
      </AppAccordion>
      <AppAccordion
        v-if="wrongChoiceItems.length"
        v-model:open="areWrongChoicesOpen"
        label="他の選択肢について"
        :control-id="`confirmation-wrong-${props.question.order}`"
      >
        <div class="divide-y divide-app-border">
          <div
            v-for="item in wrongChoiceItems"
            :key="item.originalIndex"
            class="flex gap-3 py-3 first:pt-0 last:pb-0"
          >
            <strong>{{ item.label }}</strong
            ><AppMarkdown class="min-w-0 flex-1" :content="item.text" />
          </div>
        </div>
      </AppAccordion>
    </div>
  </div>
</template>
