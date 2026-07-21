<script setup lang="ts">
/*
 * Routerガードが取得した1件の履歴を、回答時点の問題内容とともに表示する画面。
 * スナップショットを最優先し、持たない旧履歴だけ現在カタログで安全に補完する。
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { CHOICE_LABELS } from '@/constants/quiz'
import { ROUTES } from '@/router'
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

type HistoryQuestionItem =
  | AvailableHistoryQuestionItem
  | UnavailableHistoryQuestionItem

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
      const resolution = resolveHistoryQuestion(
        answer,
        currentQuestionById.value,
      )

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
        isCorrect:
          answer.selectedAnswerIndex === resolution.question.answerIndex,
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

    currentQuestionCatalogErrorMessage.value =
      '問題データを読み込めませんでした。'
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
          <WeeklyAnswerCountCard :count="156" />
        </header>

        <!-- 学習結果概要 -->
        <section
          class="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2 lg:p-8"
        >
          <div class="lg:border-r lg:border-slate-200 lg:pr-8">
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

            <p class="mt-5 font-bold text-slate-800">
              出題数
              <strong class="ml-2 text-xl font-black">
                {{ history.questionCount }}
              </strong>
              問
            </p>
          </div>

          <div class="flex flex-col items-center justify-center text-center">
            <p class="text-5xl font-black tracking-tight text-slate-950 md:text-6xl">
              {{ history.correctCount }}
              <span class="text-2xl font-bold md:text-3xl">
                /
                {{ history.questionCount }}問 正解
              </span>
            </p>

            <p class="mt-5 text-lg font-bold text-slate-700">
              正答率
              <strong class="ml-3 text-4xl font-black text-emerald-700">
                {{ history.correctRate }}%
              </strong>
            </p>

            <p class="mt-4 font-bold text-slate-700">
              間違えた問題
              <strong class="ml-2 text-2xl font-black text-rose-600">
                {{ incorrectCount }}
              </strong>
              問
            </p>
          </div>
        </section>

        <!-- 表示切り替え -->
        <section
          class="mt-5 flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <button
            type="button"
            class="inline-flex min-h-11 items-center justify-center rounded-lg border px-5 font-bold transition"
            :class="
              activeFilter === 'all'
                ? 'border-emerald-600 bg-white text-emerald-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            "
            @click="activeFilter = 'all'"
          >
            すべての問題
          </button>

          <button
            type="button"
            class="inline-flex min-h-11 items-center justify-center rounded-lg border px-5 font-bold transition"
            :class="
              activeFilter === 'incorrect'
                ? 'border-emerald-600 bg-white text-emerald-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            "
            @click="activeFilter = 'incorrect'"
          >
            間違えた問題だけ
          </button>
        </section>

        <p
          v-if="currentQuestionCatalogErrorMessage"
          class="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
        >
          {{ currentQuestionCatalogErrorMessage }}
        </p>

        <div
          v-if="isLoadingCurrentQuestionCatalog"
          class="mt-5 rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm"
        >
          <div
            class="mx-auto size-9 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600"
          />

          <p class="mt-4 font-bold text-slate-600">問題を読み込んでいます</p>
        </div>

        <EmptyState
          v-else-if="displayedQuestionItems.length === 0"
          class="mt-5"
          title="該当する問題はありません"
          description="この学習履歴には、条件に一致する問題がありません。"
        />

        <!-- 解決不能な回答も除外せず、回答順と履歴全体の件数を維持して表示する -->
        <section
          v-else
          class="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white px-5 shadow-sm md:px-6"
        >
          <article
            v-for="item in displayedQuestionItems"
            :key="`${item.answer.questionId}-${item.answer.order}`"
            class="grid gap-4 border-b border-slate-200 py-5 last:border-b-0 lg:grid-cols-[48px_minmax(0,1fr)_90px_190px] lg:items-center"
          >
            <p class="text-3xl font-black text-slate-950">
              {{ item.answer.order }}
            </p>

            <div class="min-w-0">
              <h2
                v-if="item.question"
                class="font-black leading-7 text-slate-900"
              >
                {{ item.question.question }}
              </h2>

              <h2 v-else class="font-black leading-7 text-slate-700">
                問題内容を取得できませんでした
              </h2>

              <p class="mt-1.5 text-sm font-medium text-slate-600">
                あなたの回答：
                <strong class="text-slate-900">
                  {{ getChoiceLabel(item.answer.selectedAnswerIndex) }}
                </strong>

                <span class="mx-3 text-slate-300"> | </span>

                正解：
                <strong class="text-slate-900">
                  {{
                    getChoiceLabel(
                      item.question?.answerIndex ?? item.answer.answerIndex,
                    )
                  }}
                </strong>
              </p>
            </div>

            <span
              class="inline-flex w-fit items-center justify-center rounded-lg px-4 py-1.5 text-sm font-black"
              :class="
                item.isCorrect
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-rose-100 text-rose-600'
              "
            >
              {{ item.isCorrect ? '正解' : '不正解' }}
            </span>

            <button
              v-if="item.source !== 'unavailable'"
              type="button"
              class="inline-flex min-h-11 items-center justify-center rounded-lg border border-emerald-600 bg-white px-5 font-bold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
              @click="openQuestionDetail(item)"
            >
              問題と解説を見る
            </button>

            <span
              v-else
              class="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-5 text-center text-sm font-bold text-slate-600"
            >
              問題と解説を表示できません
            </span>
          </article>
        </section>

        <div class="mt-7 flex justify-end">
          <button
            type="button"
            class="inline-flex min-h-13 min-w-55 items-center justify-center rounded-xl border border-emerald-600 bg-white px-7 text-lg font-bold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
            @click="returnToList"
          >
            一覧へ戻る
          </button>
        </div>
      </template>

      <p
        v-else-if="historyStore.detailErrorMessage"
        role="alert"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
      >
        {{ historyStore.detailErrorMessage }}
      </p>
    </div>

    <!-- 一覧と同じ解決済みQuestionを使い、回答・正解・解説のrevisionを混在させない -->
    <Teleport to="body">
      <div
        v-if="selectedItem"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-question-dialog-title"
        @click.self="closeQuestionDetail"
      >
        <section
          class="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        >
          <header
            class="sticky top-0 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-5"
          >
            <div>
              <p class="text-sm font-bold text-slate-500">
                問題
                {{ selectedItem.answer.order }}
              </p>

              <h2
                id="history-question-dialog-title"
                class="mt-1 text-xl font-black leading-8 text-slate-950"
              >
                {{ selectedItem.question.question }}
              </h2>
            </div>

            <button
              type="button"
              class="flex size-10 shrink-0 items-center justify-center rounded-full text-2xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              aria-label="閉じる"
              @click="closeQuestionDetail"
            >
              ×
            </button>
          </header>

          <div class="space-y-5 p-6">
            <section>
              <h3 class="font-black text-slate-900">あなたの回答</h3>

              <div
                class="mt-3 flex items-start gap-3 rounded-xl p-4 font-bold ring-1"
                :class="
                  selectedItem.isCorrect
                    ? 'bg-emerald-50 text-emerald-900 ring-emerald-200'
                    : 'bg-rose-50 text-rose-900 ring-rose-200'
                "
              >
                <span
                  class="inline-flex min-w-9 items-center justify-center rounded-lg bg-white px-2 py-1"
                >
                  {{ getChoiceLabel(selectedItem.answer.selectedAnswerIndex) }}
                </span>

                <span>
                  {{ selectedItem.question.choices[selectedItem.answer.selectedAnswerIndex] }}
                </span>
              </div>
            </section>

            <section v-if="!selectedItem.isCorrect">
              <h3 class="font-black text-slate-900">正解の選択肢</h3>

              <div
                class="mt-3 flex items-start gap-3 rounded-xl bg-emerald-50 p-4 font-bold text-emerald-900 ring-1 ring-emerald-200"
              >
                <span
                  class="inline-flex min-w-9 items-center justify-center rounded-lg bg-white px-2 py-1"
                >
                  {{ getChoiceLabel(selectedItem.question.answerIndex) }}
                </span>

                <span>
                  {{ selectedItem.question.choices[selectedItem.question.answerIndex] }}
                </span>
              </div>
            </section>

            <section class="rounded-xl border border-slate-200 p-5">
              <h3 class="font-black text-slate-900">解説</h3>

              <p class="mt-3 leading-8 text-slate-700">
                {{ selectedItem.question.explanation }}
              </p>
            </section>

            <section
              v-if="selectedItem.question.wrongChoiceExplanation"
              class="rounded-xl border border-slate-200 p-5"
            >
              <h3 class="font-black text-slate-900">他の選択肢について</h3>

              <div class="mt-4 space-y-3">
                <template v-for="(label, index) in CHOICE_LABELS" :key="label">
                  <p
                    v-if="
                      index !== selectedItem.question.answerIndex &&
                      selectedItem.question.wrongChoiceExplanation?.[label]
                    "
                    class="flex items-start gap-3 leading-7 text-slate-700"
                  >
                    <span
                      class="inline-flex min-w-9 items-center justify-center rounded-lg bg-emerald-50 px-2 py-0.5 font-black text-emerald-700"
                    >
                      {{ label }}
                    </span>

                    <span>
                      {{ selectedItem.question.wrongChoiceExplanation?.[label] }}
                    </span>
                  </p>
                </template>
              </div>
            </section>
          </div>

          <footer class="flex justify-end border-t border-slate-200 px-6 py-4">
            <button
              type="button"
              class="inline-flex min-h-11 min-w-30 items-center justify-center rounded-lg bg-emerald-700 px-5 font-bold text-white transition hover:bg-emerald-800"
              @click="closeQuestionDetail"
            >
              閉じる
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
  </AppLayout>
</template>
