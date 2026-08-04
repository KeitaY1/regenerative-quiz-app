<script setup lang="ts">
/*
 * 学習履歴から「今日の誤答」と「直近の苦手問題」を集計し、復習クイズを開始する画面。
 * 回答統計はreviewService、問題本文とセッション生成はQuiz Storeの現在カタログを利用する。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
import { DIFFICULTY_LABELS, THEME_LABELS } from '@/constants/quiz'
import { ROUTES } from '@/router/routes'
import { getTodayMistakeStats, getWeakQuestionStats } from '@/services/review/reviewService'
import type { ReviewQueueDisplayItem, ReviewQueueTab, ReviewQuestionStat } from '@/types/review'
import { useHistoryStore } from '@/stores/historyStore'
import { useQuizStore } from '@/stores/quizStore'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import PageHeader from '@/components/common/PageHeader.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'

type ThemeFilter = QuizTheme | 'all'
type DifficultyFilter = Difficulty | 'all'

// タブ・フィルター適用後の問題を10件ずつ表示する。
const PAGE_SIZE = 10

const router = useRouter()
const historyStore = useHistoryStore()
const quizStore = useQuizStore()

const activeTab = ref<ReviewQueueTab>('today')
const selectedTheme = ref<ThemeFilter>('all')
const selectedDifficulty = ref<DifficultyFilter>('all')
const currentPage = ref(1)
const isStartingQuiz = ref(false)
const pageError = ref('')

const themeOptions: {
  value: ThemeFilter
  label: string
}[] = [
  {
    value: 'all',
    label: 'すべて',
  },
  ...Object.entries(THEME_LABELS).map(([value, label]) => ({
    value: value as QuizTheme,
    label,
  })),
]

const difficultyOptions: {
  value: DifficultyFilter
  label: string
}[] = [
  {
    value: 'all',
    label: 'すべて',
  },
  ...Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({
    value: value as Difficulty,
    label,
  })),
]

/**
 * 問題IDをキーにしたMapです。
 *
 * 復習情報は学習履歴から取得し、
 * 問題文・テーマ・難易度は現在の問題カタログから取得します。
 */
const questionMap = computed(() => {
  return new Map<number, Question>(
    quizStore.allQuestions.map((question) => [question.id, question]),
  )
})

// 履歴回答だけから導出する統計。問題文の現在カタログ取得とは独立して再計算される。
const todayStats = computed(() => {
  return getTodayMistakeStats(historyStore.histories)
})

const weakStats = computed(() => {
  return getWeakQuestionStats(historyStore.histories, {
    recentLimit: 3,
    minimumAnswerCount: 2,
    minimumWrongCount: 2,
  })
})

/**
 * 回答履歴から算出した復習情報へ、
 * 現在の問題カタログを結合します。
 */
const attachQuestionData = (stats: ReviewQuestionStat[]): ReviewQueueDisplayItem[] => {
  return stats.flatMap((stat) => {
    const question = questionMap.value.get(stat.questionId)

    if (!question) {
      // 現在カタログから削除・非公開化された問題は、再出題できないため一覧へ含めない。
      return []
    }

    return [
      {
        ...stat,
        question,
      },
    ]
  })
}

const todayItems = computed(() => {
  return attachQuestionData(todayStats.value)
})

const weakItems = computed(() => {
  return attachQuestionData(weakStats.value)
})

// 選択中タブを起点に、絞り込み・ページング・一括復習の対象を統一する。
const activeItems = computed(() => {
  return activeTab.value === 'today' ? todayItems.value : weakItems.value
})

const filteredItems = computed(() => {
  return activeItems.value.filter((item) => {
    const matchesTheme =
      selectedTheme.value === 'all' || item.question.theme === selectedTheme.value

    const matchesDifficulty =
      selectedDifficulty.value === 'all' || item.question.difficulty === selectedDifficulty.value

    return matchesTheme && matchesDifficulty
  })
})

const totalPages = computed(() => {
  return Math.max(1, Math.ceil(filteredItems.value.length / PAGE_SIZE))
})

const paginatedItems = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE

  return filteredItems.value.slice(start, start + PAGE_SIZE)
})

// 履歴統計と問題カタログの両方が揃うまで、空状態を確定させない。
const isPageLoading = computed(() => {
  return historyStore.isLoading || quizStore.isLoading
})

const pageErrorMessage = computed(() => {
  return pageError.value || historyStore.errorMessage
})

const tabDescription = computed(() => {
  if (activeTab.value === 'today') {
    return '今日のクイズで間違えた問題を表示しています。'
  }

  return '直近の回答で不正解が多い問題を表示しています。'
})

const emptyTitle = computed(() => {
  if (activeItems.value.length === 0) {
    return activeTab.value === 'today' ? '今日間違えた問題はありません' : '苦手問題はありません'
  }

  return '条件に一致する問題はありません'
})

const emptyDescription = computed(() => {
  if (activeItems.value.length > 0) {
    return 'テーマまたは難易度の絞り込み条件を変更してください。'
  }

  if (activeTab.value === 'today') {
    return '今日のクイズで間違えた問題が、ここに表示されます。'
  }

  return '直近の回答で不正解が多い問題が、ここに表示されます。'
})

const formatTime = (input: string): string => {
  const date = new Date(input)

  if (Number.isNaN(date.getTime())) {
    return '--:--'
  }

  return new Intl.DateTimeFormat('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

const reasonText = (item: ReviewQueueDisplayItem): string => {
  if (activeTab.value === 'today') {
    return `今日 ${formatTime(item.latestIncorrectAt)} に不正解`
  }

  return `直近${item.recentAnswerCount}回中` + `${item.recentWrongCount}回不正解`
}

const changeTab = (tab: ReviewQueueTab): void => {
  activeTab.value = tab
}

const startReviewQuiz = async (questionIds: number[]): Promise<void> => {
  // ボタン連打中は同じ問題群で複数セッションを開始しない。
  if (questionIds.length === 0 || isStartingQuiz.value) {
    return
  }

  isStartingQuiz.value = true
  pageError.value = ''

  try {
    const started = await quizStore.startReviewQuiz(questionIds, 'review')

    if (!started) {
      pageError.value = quizStore.errorMessage || '復習クイズを開始できませんでした。'

      return
    }

    await router.push(ROUTES.QUIZ)
  } finally {
    isStartingQuiz.value = false
  }
}

const startSingleQuestion = async (questionId: number): Promise<void> => {
  await startReviewQuiz([questionId])
}

/**
 * 現在のページではなく、
 * 現在のフィルターに一致するすべての問題を出題します。
 */
const startFilteredReview = async (): Promise<void> => {
  const questionIds = filteredItems.value.map((item) => item.question.id)

  await startReviewQuiz(questionIds)
}

const goToPreviousPage = (): void => {
  if (currentPage.value <= 1) {
    return
  }

  currentPage.value -= 1
}

const goToNextPage = (): void => {
  if (currentPage.value >= totalPages.value) {
    return
  }

  currentPage.value += 1
}

/**
 * タブやフィルターが変わった場合は、
 * 先頭ページへ戻します。
 */
watch([activeTab, selectedTheme, selectedDifficulty], () => {
  currentPage.value = 1
  pageError.value = ''
})

watch(totalPages, (newTotalPages) => {
  if (currentPage.value > newTotalPages) {
    currentPage.value = newTotalPages
  }
})

onMounted(async () => {
  pageError.value = ''

  // 復習統計の履歴と表示用カタログは独立しているため、両方の通信を同時に開始する。
  const [, questionLoadResult] = await Promise.allSettled([
    historyStore.ensureLoaded(),
    quizStore.ensureQuestionsLoaded(),
  ])

  if (questionLoadResult.status === 'rejected') {
    console.error(
      '[ReviewQueueView] 問題の読み込みに失敗しました。',
      questionLoadResult.reason,
    )
    pageError.value = '問題データを読み込めませんでした。'
  }
})
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-280">
      <!-- ページ上部 -->
      <header class="mb-7 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader title="復習機能" description="間違えた問題を確認し、理解を深めましょう。" />
        <WeeklyAnswerCountCard class="w-full sm:w-auto" />
      </header>

      <!-- 復習機能本体 -->
      <section class="app-card overflow-hidden">
        <!-- タブ -->
        <div
          class="grid grid-cols-2 border-b border-slate-200"
          role="tablist"
          aria-label="復習対象の分類"
        >
          <button
            type="button"
            role="tab"
            id="review-tab-today"
            aria-controls="review-tab-panel"
            :aria-selected="activeTab === 'today'"
            class="relative flex min-h-14 items-center justify-center gap-2 px-3 text-sm font-bold transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:gap-3 sm:px-6 sm:text-base"
            :class="
              activeTab === 'today'
                ? 'text-primary'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            "
            @click="changeTab('today')"
          >
            今日間違えた問題

            <span
              class="inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-sm font-black"
              :class="
                activeTab === 'today'
                  ? 'bg-primary-light text-primary'
                  : 'bg-slate-100 text-slate-600'
              "
            >
              {{ todayItems.length }}
            </span>

            <span
              v-if="activeTab === 'today'"
              class="absolute inset-x-6 bottom-0 h-0.5 bg-primary"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            role="tab"
            id="review-tab-weak"
            aria-controls="review-tab-panel"
            :aria-selected="activeTab === 'weak'"
            class="relative flex min-h-14 items-center justify-center gap-2 border-l border-slate-200 px-3 text-sm font-bold transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:gap-3 sm:px-6 sm:text-base"
            :class="
              activeTab === 'weak'
                ? 'text-primary'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            "
            @click="changeTab('weak')"
          >
            苦手問題

            <span
              class="inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-sm font-black"
              :class="
                activeTab === 'weak'
                  ? 'bg-primary-light text-primary'
                  : 'bg-slate-100 text-slate-600'
              "
            >
              {{ weakItems.length }}
            </span>

            <span
              v-if="activeTab === 'weak'"
              class="absolute inset-x-6 bottom-0 h-0.5 bg-primary"
              aria-hidden="true"
            />
          </button>
        </div>

        <div
          id="review-tab-panel"
          role="tabpanel"
          :aria-labelledby="activeTab === 'today' ? 'review-tab-today' : 'review-tab-weak'"
          class="p-5 md:p-6"
        >
          <!-- 説明 -->
          <p class="text-sm font-medium text-slate-600 md:text-base">
            {{ tabDescription }}
          </p>

          <!-- フィルターと一括復習 -->
          <div class="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
            <div class="grid gap-4 sm:grid-cols-2">
              <!-- テーマフィルター -->
              <label class="block">
                <span class="mb-2 block text-sm font-bold text-slate-700"> テーマ </span>

                <div class="relative">
                  <select v-model="selectedTheme" class="app-select min-h-13 font-medium">
                    <option
                      v-for="option in themeOptions"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ option.label }}
                    </option>
                  </select>

                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    class="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-500"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              </label>

              <!-- 難易度フィルター -->
              <label class="block">
                <span class="mb-2 block text-sm font-bold text-slate-700"> 難易度 </span>

                <div class="relative">
                  <select v-model="selectedDifficulty" class="app-select min-h-13 font-medium">
                    <option
                      v-for="option in difficultyOptions"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ option.label }}
                    </option>
                  </select>

                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    class="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-500"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              </label>
            </div>

            <!-- 現在の絞り込み結果を一括復習 -->
            <AppButton
              size="lg"
              :disabled="filteredItems.length === 0 || isStartingQuiz"
              class="w-full xl:w-auto"
              @click="startFilteredReview"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" class="mr-2 size-4" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>

              現在の絞り込み結果
              {{ filteredItems.length }}問をまとめて復習する
            </AppButton>
          </div>

          <AppAlert v-if="pageErrorMessage" class="mt-4">
            {{ pageErrorMessage }}
          </AppAlert>

          <!-- 読み込み中 -->
          <AppLoadingState
            v-if="isPageLoading"
            class="mt-5 min-h-64"
            message="問題を読み込んでいます"
          />

          <!-- 空状態 -->
          <EmptyState
            v-else-if="!pageErrorMessage && filteredItems.length === 0"
            class="mt-5"
            :title="emptyTitle"
            :description="emptyDescription"
          >
            <template #icon>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                class="size-6 text-primary"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </template>
          </EmptyState>

          <!-- 問題一覧 -->
          <div
            v-else-if="filteredItems.length > 0"
            class="mt-5 overflow-hidden rounded-2xl border border-slate-300"
          >
            <article
              v-for="item in paginatedItems"
              :key="item.question.id"
              class="grid gap-5 border-b border-slate-200 px-5 py-4 last:border-b-0 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <AppBadge tone="green"> {{ THEME_LABELS[item.question.theme] }} </AppBadge>

                  <AppBadge tone="slate">
                    {{ DIFFICULTY_LABELS[item.question.difficulty] }}
                  </AppBadge>
                </div>

                <h2 class="mt-2 text-sm font-bold leading-6 text-slate-900 md:text-base">
                  {{ item.question.question }}
                </h2>

                <p class="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-app-muted">
                  <span class="font-black text-error" aria-hidden="true">×</span>
                  <span>{{ reasonText(item) }}</span>
                </p>
              </div>

              <AppButton
                variant="secondary"
                :disabled="isStartingQuiz"
                class="w-full lg:w-auto lg:min-w-46.25"
                @click="startSingleQuestion(item.question.id)"
              >
                この問題を解く
              </AppButton>
            </article>
          </div>

          <!-- ページネーション -->
          <nav
            v-if="filteredItems.length > PAGE_SIZE"
            class="mt-6 flex items-center justify-center gap-3 sm:gap-6"
            aria-label="復習問題のページ切り替え"
          >
            <AppButton
              variant="secondary"
              :disabled="currentPage === 1"
              class="min-w-22 sm:min-w-25"
              @click="goToPreviousPage"
            >
              前へ
            </AppButton>

            <p class="min-w-12 text-center font-bold text-slate-800" aria-live="polite">
              {{ currentPage }}
              /
              {{ totalPages }}
            </p>

            <AppButton
              variant="secondary"
              :disabled="currentPage === totalPages"
              class="min-w-22 sm:min-w-25"
              @click="goToNextPage"
            >
              次へ
            </AppButton>
          </nav>
        </div>
      </section>
    </div>
  </AppLayout>
</template>
