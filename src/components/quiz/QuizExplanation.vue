<script setup lang="ts">
/*
 * 採点済みQuestionを基準に、正誤、Markdown解説、任意図解、誤答解説を表示する。
 * 図解取得とMarkdown解析は専用層へ委譲し、このコンポーネントは表示順と開閉状態だけを担う。
 */
import { computed, ref, watch } from 'vue'
import AppAccordion from '@/components/common/AppAccordion.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppMarkdown from '@/components/common/AppMarkdown.vue'
import BookmarkButton from '@/components/bookmark/BookmarkButton.vue'
import QuestionDiagram from '@/components/quiz/QuestionDiagram.vue'
import { CHOICE_LABELS, getCategoryLabel } from '@/constants/quiz'
import { useQuestionDiagram } from '@/composables/useQuestionDiagram'
import {
  createDisplayWrongChoiceExplanations,
  resolveDisplayChoice,
} from '@/services/quiz/choiceOrderService'
import { formatKeyTermLabel } from '@/services/quiz/questionKeyTermService'
import { useAuthStore } from '@/stores/authStore'
import type { Question } from '@/types/question'
import type { DisplayChoice, QuizAnswer } from '@/types/quiz'

const props = defineProps<{
  question: Question
  answer: QuizAnswer
  displayChoices: DisplayChoice[]
  currentNumber: number
  total: number
  isLast: boolean
  isReviewAdditionConfirmed: boolean
}>()

const emit = defineEmits<{
  next: []
}>()

const authStore = useAuthStore()
const diagramIdentity = computed(() => ({
  category: props.question.category,
  sourceId: props.question.sourceId,
}))
const diagramKey = computed(() => {
  return `${props.question.category}:${props.question.sourceId}`
})
const { questionDiagram } = useQuestionDiagram(diagramIdentity)
const isDiagramOpen = ref(false)
const areWrongChoicesOpen = ref(false)
const failedDiagramPath = ref<string | null>(null)

// 同じViewインスタンスで問題だけが変わっても、前問の開閉・画像失敗状態を引き継がない。
watch(diagramKey, () => {
  isDiagramOpen.value = false
  areWrongChoicesOpen.value = false
  failedDiagramPath.value = null
})

const selectedDisplayChoice = computed(() => {
  return resolveDisplayChoice(props.displayChoices, props.answer.selectedAnswerIndex)
})

const correctDisplayChoice = computed(() => {
  return resolveDisplayChoice(props.displayChoices, props.question.answerIndex)
})

const selectedChoiceLabel = computed(() => {
  const displayIndex = selectedDisplayChoice.value?.displayIndex

  return displayIndex === undefined ? '' : CHOICE_LABELS[displayIndex]
})

const correctChoiceLabel = computed(() => {
  const displayIndex = correctDisplayChoice.value?.displayIndex

  return displayIndex === undefined ? '' : CHOICE_LABELS[displayIndex]
})

// 説明の検索は元ラベル、利用者に見せるラベルはシャッフル後の表示位置を使う。
const wrongChoiceItems = computed(() => {
  return createDisplayWrongChoiceExplanations(
    props.displayChoices,
    props.question.answerIndex,
    props.question.wrongChoiceExplanation,
  )
})

const diagramPanelId = computed(() => {
  return `question-diagram-${props.question.category}-${props.question.sourceId}`
})

const displayedDiagram = computed(() => {
  const diagram = questionDiagram.value

  // 読込に失敗した画像は再描画ループを避け、図解のない問題と同じ表示へ戻す。
  if (!diagram || diagram.imagePath === failedDiagramPath.value) {
    return null
  }

  return diagram
})

const wrongChoicesPanelId = computed(() => {
  return `wrong-choice-explanations-${props.question.id}`
})

const handleDiagramError = (): void => {
  failedDiagramPath.value = displayedDiagram.value?.imagePath ?? null
  isDiagramOpen.value = false
}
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
          <AppBadge>{{ getCategoryLabel(props.question.category) }}</AppBadge>
        </div>

        <h3 class="mt-5 app-section-heading quiz-section-heading">問題文</h3>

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
          <h3 class="app-section-heading quiz-section-heading">あなたの回答</h3>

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
              {{ selectedChoiceLabel }}
            </span>

            <span class="min-w-0 wrap-break-word">
              {{ selectedDisplayChoice?.choice.text }}
            </span>
          </p>
        </section>

        <section v-if="!props.answer.isCorrect">
          <h3 class="app-section-heading quiz-section-heading">正解の選択肢</h3>

          <p
            class="mt-3 flex items-start gap-3 rounded-xl border border-green-200 bg-success-light p-3 font-bold leading-7 text-green-900"
          >
            <span
              class="inline-flex min-w-9 items-center justify-center rounded-lg bg-app-surface px-2 py-1 text-success"
            >
              {{ correctChoiceLabel }}
            </span>

            <span class="min-w-0 wrap-break-word">
              {{ correctDisplayChoice?.choice.text }}
            </span>
          </p>
        </section>
      </div>

      <!-- 解説 -->
      <section class="border-t border-app-border px-5 py-5 sm:px-6 sm:py-6">
        <h3 class="app-section-heading quiz-section-heading">解説</h3>

        <AppMarkdown class="mt-3" :content="props.question.explanation" />
      </section>

      <!-- 初学者が解説と用語を続けて確認できるよう、補助教材は折りたたまず表示する。 -->
      <section class="px-5 py-5">
        <h3 class="app-section-heading quiz-section-heading">この問題のキーワード</h3>

        <dl class="mt-3 divide-y divide-app-border rounded-xl border border-app-border px-4">
          <div
            v-for="keyTerm in props.question.keyTerms"
            :key="keyTerm.term"
            class="py-4 first:pt-3 last:pb-3"
          >
            <dt class="app-section-heading word-section-heading">
              {{ formatKeyTermLabel(keyTerm) }}
            </dt>

            <dd class="app-body-text">
              {{ keyTerm.description }}
            </dd>
          </div>
        </dl>
      </section>

      <section v-if="displayedDiagram || wrongChoiceItems.length > 0" class="px-5 py-5">
        <div class="space-y-3">
          <AppAccordion
            v-if="displayedDiagram"
            v-model:open="isDiagramOpen"
            :label="isDiagramOpen ? '図解を閉じる' : '図解を見る'"
            :control-id="diagramPanelId"
          >
            <QuestionDiagram
              :key="displayedDiagram.imagePath"
              :diagram="displayedDiagram"
              embedded
              @error="handleDiagramError"
            />
          </AppAccordion>

          <AppAccordion
            v-if="wrongChoiceItems.length > 0"
            v-model:open="areWrongChoicesOpen"
            label="他の選択肢について"
            :control-id="wrongChoicesPanelId"
          >
            <div class="divide-y divide-slate-100">
              <div
                v-for="item in wrongChoiceItems"
                :key="item.originalIndex"
                class="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
              >
                <span
                  class="inline-flex min-w-9 items-center justify-center rounded-lg bg-slate-100 px-2 py-0.5 font-black text-slate-700"
                >
                  {{ item.label }}
                </span>

                <AppMarkdown class="flex-1" :content="item.text" />
              </div>
            </div>
          </AppAccordion>
        </div>
      </section>
    </section>

    <p
      v-if="!props.answer.isCorrect && props.isReviewAdditionConfirmed"
      class="flex items-center gap-2 text-sm leading-6 font-normal text-app-muted"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        class="size-4 shrink-0"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M20 11a8 8 0 1 0-2.3 5.7" />
        <path d="M20 4v7h-7" />
      </svg>

      復習できるよう、「今日間違えた問題」に追加しました。
    </p>

    <!-- 下部操作 -->
    <div class="flex flex-col gap-3 pt-2 sm:flex-row sm:justify-end">
      <div v-if="authStore.isAuthenticated" class="hidden lg:block">
        <BookmarkButton :question-id="props.question.id" size="lg" />
      </div>

      <AppButton size="lg" class="h-14 w-full sm:w-auto sm:min-w-52" @click="emit('next')">
        {{ props.isLast ? '結果を見る' : '次の問題へ' }}
        <span aria-hidden="true">→</span>
      </AppButton>
    </div>
  </div>
</template>
