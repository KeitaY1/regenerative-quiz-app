<script setup lang="ts">
/*
 * 学習履歴から「今日の誤答」と「直近の苦手問題」を集計し、復習クイズを開始する画面。
 * 回答統計はreviewService、問題本文とセッション生成はQuiz Storeの現在カタログを利用する。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { DIFFICULTY_LABELS, THEME_LABELS } from '@/constants/quiz'
import { ROUTES } from '@/router'
import { getTodayMistakeStats, getWeakQuestionStats } from '@/services/review/reviewService'
import type { ReviewQueueDisplayItem, ReviewQueueTab, ReviewQuestionStat } from '@/types/review'
import { useHistoryStore } from '@/stores/historyStore'
import { useQuizStore } from '@/stores/quizStore'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import PageHeader from '@/components/common/PageHeader.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'

type ThemeFilter = QuizTheme | 'all'
type DifficultyFilter = Difficulty | 'all'

// タブ・フィルター適用後の問題を4件ずつ表示する。
const PAGE_SIZE = 4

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

const difficultyBadgeClass = (difficulty: Difficulty): string => {
  const classMap: Record<Difficulty, string> = {
    beginner: 'border-blue-200 bg-blue-50 text-blue-700',
    intermediate: 'border-amber-200 bg-amber-50 text-amber-700',
    advanced: 'border-rose-200 bg-rose-50 text-rose-700',
  }

  return classMap[difficulty]
}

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

  try {
    // 履歴統計へ問題文・テーマ・難易度を付与するため、現在カタログを準備する。
    await quizStore.ensureQuestionsLoaded()
  } catch (error) {
    console.error('[ReviewQueueView] 問題の読み込みに失敗しました。', error)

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
        <WeeklyAnswerCountCard :count="156" />
      </header>

      <!-- 復習機能本体 -->
      <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <!-- タブ -->
        <div
          class="grid max-w-152.5 grid-cols-2 border-b border-slate-200"
          role="tablist"
          aria-label="復習対象の分類"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'today'"
            class="relative flex min-h-14 items-center justify-center gap-3 px-6 text-base font-bold transition"
            :class="
              activeTab === 'today'
                ? 'text-emerald-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            "
            @click="changeTab('today')"
          >
            今日間違えた問題

            <span
              class="inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-sm font-black"
              :class="
                activeTab === 'today'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              "
            >
              {{ todayItems.length }}
            </span>

            <span
              v-if="activeTab === 'today'"
              class="absolute inset-x-6 bottom-0 h-0.5 bg-emerald-600"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'weak'"
            class="relative flex min-h-14 items-center justify-center gap-3 border-l border-slate-200 px-6 text-base font-bold transition"
            :class="
              activeTab === 'weak'
                ? 'text-emerald-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            "
            @click="changeTab('weak')"
          >
            苦手問題

            <span
              class="inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-sm font-black"
              :class="
                activeTab === 'weak'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              "
            >
              {{ weakItems.length }}
            </span>

            <span
              v-if="activeTab === 'weak'"
              class="absolute inset-x-6 bottom-0 h-0.5 bg-emerald-600"
              aria-hidden="true"
            />
          </button>
        </div>

        <div class="p-5 md:p-6">
          <!-- 説明 -->
          <p class="text-sm font-medium text-slate-600 md:text-base">
            {{ tabDescription }}
          </p>

          <!-- フィルターと一括復習 -->
          <div class="mt-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
              <!-- テーマフィルター -->
              <label class="block">
                <span class="mb-2 block text-sm font-bold text-slate-700"> テーマ </span>

                <div class="relative">
                  <select
                    v-model="selectedTheme"
                    class="min-h-13 min-w-45 appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                  >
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
                  <select
                    v-model="selectedDifficulty"
                    class="min-h-13 min-w-45 appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                  >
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
            <button
              type="button"
              :disabled="filteredItems.length === 0 || isStartingQuiz"
              class="inline-flex min-h-13 items-center justify-center rounded-xl border border-emerald-700 bg-emerald-700 px-6 text-base font-bold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
              @click="startFilteredReview"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" class="mr-2 size-4" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>

              現在の絞り込み結果
              {{ filteredItems.length }}問をまとめて復習する
            </button>
          </div>

          <p
            v-if="pageError"
            class="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
          >
            {{ pageError }}
          </p>

          <!-- 読み込み中 -->
          <div
            v-if="quizStore.isLoading"
            class="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center"
          >
            <div
              class="mx-auto size-8 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600"
            />

            <p class="mt-4 font-bold text-slate-600">問題を読み込んでいます</p>
          </div>

          <!-- 空状態 -->
          <EmptyState
            v-else-if="filteredItems.length === 0"
            class="mt-5"
            :title="emptyTitle"
            :description="emptyDescription"
          >
            <template #icon>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                class="size-6 text-emerald-700"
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
          <div v-else class="mt-5 overflow-hidden rounded-2xl border border-slate-200">
            <article
              v-for="item in paginatedItems"
              :key="item.question.id"
              class="grid gap-5 border-b border-slate-200 px-5 py-4 last:border-b-0 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="inline-flex items-center rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"
                  >
                    {{ THEME_LABELS[item.question.theme] }}
                  </span>

                  <span
                    class="inline-flex items-center rounded-lg border px-3 py-1 text-xs font-bold"
                    :class="difficultyBadgeClass(item.question.difficulty)"
                  >
                    {{ DIFFICULTY_LABELS[item.question.difficulty] }}
                  </span>
                </div>

                <h2 class="mt-2 text-sm font-bold leading-6 text-slate-900 md:text-base">
                  {{ item.question.question }}
                </h2>

                <p class="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-rose-600">
                  <span aria-hidden="true">×</span>
                  {{ reasonText(item) }}
                </p>
              </div>

              <button
                type="button"
                :disabled="isStartingQuiz"
                class="inline-flex min-h-12 min-w-46.25 items-center justify-center rounded-xl border border-emerald-700 bg-white px-5 font-bold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                @click="startSingleQuestion(item.question.id)"
              >
                この問題を解く
              </button>
            </article>
          </div>

          <!-- ページネーション -->
          <nav
            v-if="filteredItems.length > PAGE_SIZE"
            class="mt-6 flex items-center justify-center gap-6"
            aria-label="復習問題のページ切り替え"
          >
            <button
              type="button"
              :disabled="currentPage === 1"
              class="inline-flex min-h-12 min-w-25 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
              @click="goToPreviousPage"
            >
              前へ
            </button>

            <p class="min-w-15 text-center font-bold text-slate-800">
              {{ currentPage }}
              /
              {{ totalPages }}
            </p>

            <button
              type="button"
              :disabled="currentPage === totalPages"
              class="inline-flex min-h-12 min-w-25 items-center justify-center rounded-xl border border-emerald-700 bg-white px-5 font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              @click="goToNextPage"
            >
              次へ
            </button>
          </nav>
        </div>
      </section>
    </div>
  </AppLayout>
</template>
