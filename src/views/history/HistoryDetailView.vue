<script setup lang="ts">
/*
 * Routerガードが取得した1件の履歴を、回答時点の問題内容とともに表示する画面。
 * スナップショットを最優先し、持たない旧履歴だけ現在カタログで安全に補完する。
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
import AppMarkdown from '@/components/common/AppMarkdown.vue'
import AppModal from '@/components/common/AppModal.vue'
import { CHOICE_LABELS } from '@/constants/quiz'
import { ROUTES } from '@/router/routes'
import {
  getHistoryDifficultyLabel,
  getHistoryModeLabel,
  getHistoryThemeLabel,
  resolveHistoryQuestion,
} from '@/services/history/historyService'
import type { HistoryAnswer } from '@/types/history'
import { useHistoryStore } from '@/stores/historyStore'
import { useQuizStore } from '@/stores/quizStore'
import type { Question } from '@/types/question'
import PageHeader from '@/components/common/PageHeader.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'

type QuestionFilter = 'all' | 'incorrect'

type AvailableHistoryQuestionItem = {
  answer: HistoryAnswer
  question: Question
  source: 'snapshot' | 'current'
  isCorrect: boolean
}

type UnavailableHistoryQuestionItem = {
  answer: HistoryAnswer
  question: null
  source: 'unavailable'
  isCorrect: boolean
}

type HistoryQuestionItem = AvailableHistoryQuestionItem | UnavailableHistoryQuestionItem

// Routerの/history/:historyIdからprops:trueで渡される、表示対象のセッションID。
const props = defineProps<{
  historyId: string
}>()

const router = useRouter()
const historyStore = useHistoryStore()
const quizStore = useQuizStore()

const activeFilter = ref<QuestionFilter>('all')

// 解決済みQuestionを保持し、一覧とモーダルが同じrevisionの内容を参照する。
const selectedItem = ref<AvailableHistoryQuestionItem | null>(null)

// モーダルでは、正解選択肢と空の説明を除いた項目だけを表示する。
const selectedWrongChoiceItems = computed(() => {
  const question = selectedItem.value?.question

  if (!question) {
    return []
  }

  return CHOICE_LABELS.flatMap((label, index) => {
    const text = question.wrongChoiceExplanation?.[label]

    if (index === question.answerIndex || typeof text !== 'string' || !text.trim()) {
      return []
    }

    return {
      label,
      text,
    }
  })
})

const currentQuestionCatalogErrorMessage = ref('')

const isLoadingCurrentQuestionCatalog = ref(false)

// Routerガードが詳細APIからStoreへ登録した履歴を、historyIdで参照する。
const history = computed(() => {
  return historyStore.getHistoryById(props.historyId)
})

// キーは問題ID、値は現在公開中の問題。スナップショットなし履歴の補完に限定して使う。
const currentQuestionById = computed(() => {
  return new Map<number, Question>(
    quizStore.allQuestions.map((question) => [question.id, question]),
  )
})

// 全回答にスナップショットがあれば、現在カタログのAPI・IndexedDB読込は不要となる。
const needsCurrentQuestionCatalog = computed(() => {
  return history.value?.answers.some((answer) => !answer.question) ?? false
})

/**
 * 回答順を維持したまま、各回答へ同じrevisionに基づくQuestionと正誤を結び付ける。
 * 解決不能な回答も削除せず、question:nullの行として履歴件数に残す。
 */
const questionItems = computed<HistoryQuestionItem[]>(() => {
  if (!history.value) {
    return []
  }

  return [...history.value.answers]
    .sort((a, b) => a.order - b.order)
    .map((answer): HistoryQuestionItem => {
      const resolution = resolveHistoryQuestion(answer, currentQuestionById.value)

      if (resolution.source === 'unavailable') {
        // 本文を安全に再現できなくても、回答済み・回答順・保存済み正誤は表示へ残す。
        return {
          answer,
          question: null,
          source: resolution.source,
          isCorrect: answer.isCorrect,
        }
      }

      return {
        answer,
        question: resolution.question,
        source: resolution.source,
        // 解決済み問題の正解indexを基準にし、別revisionの正誤情報を混在させない。
        isCorrect: answer.selectedAnswerIndex === resolution.question.answerIndex,
      }
    })
})

// 「不正解のみ」も解決済みQuestionから算出したisCorrectを基準にする。
const displayedQuestionItems = computed(() => {
  if (activeFilter.value === 'incorrect') {
    return questionItems.value.filter((item) => !item.isCorrect)
  }

  return questionItems.value
})

const themeLabel = computed(() => {
  if (!history.value) {
    return ''
  }

  return getHistoryThemeLabel(history.value, currentQuestionById.value)
})

const difficultyLabel = computed(() => {
  if (!history.value) {
    return ''
  }

  return getHistoryDifficultyLabel(history.value, currentQuestionById.value)
})

const incorrectCount = computed(() => {
  return history.value ? history.value.questionCount - history.value.correctCount : 0
})

const formatHistoryDateTime = (input: string): string => {
  const date = new Date(input)

  if (Number.isNaN(date.getTime())) {
    return '日時不明'
  }

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')

  return `${year}/${month}/${day} ` + `${hour}:${minute}`
}

const getChoiceLabel = (index: number): string => {
  return CHOICE_LABELS[index] ?? '-'
}

const openQuestionDetail = (item: AvailableHistoryQuestionItem): void => {
  // 一覧で解決したQuestionをそのまま保持し、モーダルで現在版を再検索しない。
  selectedItem.value = item
}

const closeQuestionDetail = (): void => {
  selectedItem.value = null
}

const returnToList = async (): Promise<void> => {
  await router.push(ROUTES.HISTORY)
}

onMounted(async () => {
  currentQuestionCatalogErrorMessage.value = ''

  if (!needsCurrentQuestionCatalog.value) {
    // 回答時点のスナップショットだけで再現できる履歴は、現在カタログに依存させない。
    return
  }

  isLoadingCurrentQuestionCatalog.value = true

  try {
    // 互換履歴に不足する回答がある場合だけ、APIまたはIndexedDBから現在問題を補う。
    await quizStore.ensureQuestionsLoaded()
  } catch (error) {
    console.error('[HistoryDetailView] 問題データの読み込みに失敗しました。', error)

    currentQuestionCatalogErrorMessage.value = '問題データを読み込めませんでした。'
    // 取得失敗後もスナップショット付き回答と、表示不能の回答行はそのまま描画する。
  } finally {
    isLoadingCurrentQuestionCatalog.value = false
  }
})
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-280">
      <template v-if="history">
        <!-- ページヘッダー -->
        <header class="mb-7 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <PageHeader title="学習履歴詳細" description="実施したクイズ内容と結果を確認できます。" />
          <WeeklyAnswerCountCard :count="156" class="w-full sm:w-auto" />
        </header>

        <!-- 学習結果概要 -->
        <section
          class="app-card grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)] lg:p-8"
        >
          <div>
            <p class="text-xl font-black text-slate-900 md:text-2xl">
              {{ formatHistoryDateTime(history.completedAt) }}
            </p>

            <div class="mt-4">
              <!-- 学習種別は中立色 -->
              <span
                class="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-sm font-bold text-slate-800"
              >
                {{ getHistoryModeLabel(history) }}
              </span>
            </div>

            <div class="mt-4 flex flex-wrap gap-3">
              <AppBadge tone="green"> テーマ：{{ themeLabel }} </AppBadge>

              <AppBadge tone="orange"> 難易度：{{ difficultyLabel }} </AppBadge>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="rounded-xl border border-app-border bg-slate-50 p-4">
              <p class="text-sm font-bold text-app-muted">出題数</p>
              <p class="mt-1 text-2xl font-black text-app-text">
                {{ history.questionCount }}<span class="ml-1 text-base">問</span>
              </p>
            </div>

            <div class="rounded-xl border border-app-border bg-slate-50 p-4">
              <p class="text-sm font-bold text-app-muted">正解</p>
              <p class="mt-1 text-2xl font-black text-app-text">
                {{ history.correctCount }}<span class="ml-1 text-base">問</span>
              </p>
            </div>

            <div class="rounded-xl border border-app-border bg-slate-50 p-4">
              <p class="text-sm font-bold text-app-muted">正答率</p>
              <p class="mt-1 text-2xl font-black text-primary">{{ history.correctRate }}%</p>
            </div>

            <div class="rounded-xl border border-app-border bg-slate-50 p-4">
              <p class="text-sm font-bold text-app-muted">間違えた問題</p>
              <p class="mt-1 text-2xl font-black text-error">
                {{ incorrectCount }}<span class="ml-1 text-base text-app-text">問</span>
              </p>
            </div>
          </div>
        </section>

        <!-- 表示切り替え -->
        <section
          class="app-card mt-5 grid grid-cols-2 gap-2 p-2 sm:flex sm:gap-3 sm:p-4"
          role="group"
          aria-label="表示する問題"
        >
          <button
            type="button"
            class="inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-sm font-bold transition focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:px-5 sm:text-base"
            :class="
              activeFilter === 'all'
                ? 'border-primary bg-primary-light text-primary hover:border-primary'
                : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
            "
            :aria-pressed="activeFilter === 'all'"
            @click="activeFilter = 'all'"
          >
            すべての問題
          </button>

          <button
            type="button"
            class="inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-sm font-bold transition focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:px-5 sm:text-base"
            :class="
              activeFilter === 'incorrect'
                ? 'border-primary bg-primary-light text-primary hover:border-primary'
                : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
            "
            :aria-pressed="activeFilter === 'incorrect'"
            @click="activeFilter = 'incorrect'"
          >
            間違えた問題だけ
          </button>
        </section>

        <AppAlert v-if="currentQuestionCatalogErrorMessage" class="mt-5">
          {{ currentQuestionCatalogErrorMessage }}
        </AppAlert>

        <AppLoadingState
          v-if="isLoadingCurrentQuestionCatalog"
          class="mt-5 min-h-64"
          message="問題を読み込んでいます"
        />

        <EmptyState
          v-else-if="!currentQuestionCatalogErrorMessage && displayedQuestionItems.length === 0"
          class="mt-5"
          title="該当する問題はありません"
          description="この学習履歴には、条件に一致する問題がありません。"
        />

        <!-- 解決不能な回答も除外せず、回答順と履歴全体の件数を維持して表示する -->
        <section
          v-else-if="displayedQuestionItems.length > 0"
          class="app-card mt-5 overflow-hidden"
        >
          <article
            v-for="item in displayedQuestionItems"
            :key="`${item.answer.questionId}-${item.answer.order}`"
            class="grid gap-4 border-b border-slate-200 p-5 last:border-b-0 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
          >
            <div class="flex min-w-0 items-start gap-4">
              <p
                class="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 font-black text-app-text"
              >
                {{ item.answer.order }}
              </p>

              <div class="min-w-0 flex-1">
                <h2 v-if="item.question" class="font-black leading-7 text-slate-900">
                  {{ item.question.question }}
                </h2>

                <h2 v-else class="font-black leading-7 text-slate-700">
                  問題内容を取得できませんでした
                </h2>

                <p class="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium text-slate-600">
                  <span>
                    あなたの回答：
                    <strong class="text-slate-900">
                      {{ getChoiceLabel(item.answer.selectedAnswerIndex) }}
                    </strong>
                  </span>

                  <span>
                    正解：
                    <strong class="text-slate-900">
                      {{ getChoiceLabel(item.question?.answerIndex ?? item.answer.answerIndex) }}
                    </strong>
                  </span>
                </p>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-[auto_minmax(190px,auto)] sm:items-center">
              <span
                class="inline-flex w-fit items-center justify-center rounded-lg px-4 py-1.5 text-sm font-black"
                :class="
                  item.isCorrect ? 'bg-success-light text-success' : 'bg-error-light text-error'
                "
              >
                {{ item.isCorrect ? '正解' : '不正解' }}
              </span>

              <AppButton
                v-if="item.source !== 'unavailable'"
                variant="secondary"
                class="w-full"
                @click="openQuestionDetail(item)"
              >
                問題と解説を見る
              </AppButton>

              <span
                v-else
                class="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-5 text-center text-sm font-bold text-slate-600"
              >
                問題と解説を表示できません
              </span>
            </div>
          </article>
        </section>

        <div class="mt-7 flex justify-end">
          <AppButton
            variant="secondary"
            size="lg"
            class="w-full sm:w-auto sm:min-w-55"
            @click="returnToList"
          >
            一覧へ戻る
          </AppButton>
        </div>
      </template>

      <AppAlert v-else-if="historyStore.detailErrorMessage">
        {{ historyStore.detailErrorMessage }}
      </AppAlert>
    </div>

    <!-- 一覧と同じ解決済みQuestionを使い、回答・正解・解説のrevisionを混在させない -->
    <template v-if="selectedItem">
      <AppModal :open="true" title-id="history-question-dialog-title" @close="closeQuestionDetail">
        <template #header>
          <div>
            <p class="app-caption">
              問題
              {{ selectedItem.answer.order }}
            </p>

            <h2
              id="history-question-dialog-title"
              class="mt-1 text-xl font-black leading-8 text-app-text"
            >
              {{ selectedItem.question.question }}
            </h2>
          </div>
        </template>

        <div class="space-y-6">
          <div class="grid gap-5" :class="selectedItem.isCorrect ? '' : 'md:grid-cols-2'">
            <section>
              <h3 class="font-black text-slate-900">あなたの回答</h3>

              <div
                class="mt-3 flex items-start gap-3 rounded-xl border p-4 font-bold leading-7"
                :class="
                  selectedItem.isCorrect
                    ? 'border-green-200 bg-success-light text-green-900'
                    : 'border-red-200 bg-error-light text-red-900'
                "
              >
                <span
                  class="inline-flex min-w-9 items-center justify-center rounded-lg bg-white px-2 py-1"
                  :class="selectedItem.isCorrect ? 'text-success' : 'text-error'"
                >
                  {{ getChoiceLabel(selectedItem.answer.selectedAnswerIndex) }}
                </span>

                <span class="min-w-0 wrap-break-word">
                  {{ selectedItem.question.choices[selectedItem.answer.selectedAnswerIndex] }}
                </span>
              </div>
            </section>

            <section v-if="!selectedItem.isCorrect">
              <h3 class="font-black text-slate-900">正解の選択肢</h3>

              <div
                class="mt-3 flex items-start gap-3 rounded-xl border border-green-200 bg-success-light p-4 font-bold leading-7 text-green-900"
              >
                <span
                  class="inline-flex min-w-9 items-center justify-center rounded-lg bg-white px-2 py-1 text-success"
                >
                  {{ getChoiceLabel(selectedItem.question.answerIndex) }}
                </span>

                <span class="min-w-0 wrap-break-word">
                  {{ selectedItem.question.choices[selectedItem.question.answerIndex] }}
                </span>
              </div>
            </section>
          </div>

          <section class="border-t border-slate-200 pt-5">
            <h3 class="app-section-title">解説</h3>

            <AppMarkdown class="mt-3" :content="selectedItem.question.explanation" />
          </section>

          <section
            v-if="selectedWrongChoiceItems.length > 0"
            class="border-t border-slate-200 pt-5"
          >
            <h3 class="app-section-title">他の選択肢について</h3>

            <div class="mt-3 divide-y divide-slate-100">
              <div
                v-for="item in selectedWrongChoiceItems"
                :key="item.label"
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
          </section>
        </div>

        <template #footer>
          <div class="flex justify-end">
            <AppButton variant="secondary" class="min-w-30" @click="closeQuestionDetail">
              閉じる
            </AppButton>
          </div>
        </template>
      </AppModal>
    </template>
  </AppLayout>
</template>
