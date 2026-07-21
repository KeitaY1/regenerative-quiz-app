<script setup lang="ts">
/*
 * 学習履歴を期間・テーマ・難易度で絞り込み、一覧と集計値を表示する画面。
 * 履歴はHistory Store、スナップショットの解決と集計はhistoryServiceへ委譲する。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { DIFFICULTY_LABELS, THEME_LABELS } from '@/constants/quiz'
import { buildHistoryDetailPath } from '@/router'
import {
  filterHistories,
  getHistoryThemeLabel,
  getTotalAnswerCount,
  HistoryDifficultyFilter,
  HistoryPeriodFilter,
  HistoryThemeFilter,
} from '@/services/history/historyService'
import { useHistoryStore } from '@/stores/historyStore'
import { useQuizStore } from '@/stores/quizStore'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import PageHeader from '@/components/common/PageHeader.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'

// 1ページあたりの履歴件数。PCテーブルとモバイルカードで同じ配列を共有する。
const PAGE_SIZE = 10

const router = useRouter()
const historyStore = useHistoryStore()
const quizStore = useQuizStore()

const selectedPeriod = ref<HistoryPeriodFilter>('30days')

const selectedTheme = ref<HistoryThemeFilter>('all')

const selectedDifficulty = ref<HistoryDifficultyFilter>('all')

const currentPage = ref(1)
const errorMessage = ref('')

const periodOptions: Array<{
  value: HistoryPeriodFilter
  label: string
}> = [
  {
    value: '7days',
    label: '直近7日',
  },
  {
    value: '30days',
    label: '直近30日',
  },
  {
    value: 'all',
    label: 'すべて',
  },
]

const themeOptions: Array<{
  value: HistoryThemeFilter
  label: string
}> = [
  {
    value: 'all',
    label: 'すべて',
  },
  ...Object.entries(THEME_LABELS).map(([value, label]) => ({
    value: value as QuizTheme,
    label,
  })),
]

const difficultyOptions: Array<{
  value: HistoryDifficultyFilter
  label: string
}> = [
  {
    value: 'all',
    label: 'すべて',
  },
  ...Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({
    value: value as Difficulty,
    label,
  })),
]

// キーは問題ID、値は現在公開中の問題。スナップショットのない互換履歴の補完にだけ使う。
const questionMap = computed(() => {
  return new Map<number, Question>(
    quizStore.allQuestions.map((question) => [question.id, question]),
  )
})

// 保存済みスナップショットを優先して解決した問題情報で、表示条件をまとめて適用する。
const filteredHistories = computed(() => {
  return filterHistories(
    historyStore.histories,
    {
      period: selectedPeriod.value,
      theme: selectedTheme.value,
      difficulty: selectedDifficulty.value,
    },
    questionMap.value,
  )
})

const historyCount = computed(() => {
  return filteredHistories.value.length
})

const totalAnswerCount = computed(() => {
  return getTotalAnswerCount(filteredHistories.value)
})

const totalPages = computed(() => {
  return Math.max(1, Math.ceil(filteredHistories.value.length / PAGE_SIZE))
})

const paginatedHistories = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE

  return filteredHistories.value.slice(start, start + PAGE_SIZE)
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

const resetFilters = (): void => {
  selectedPeriod.value = '30days'
  selectedTheme.value = 'all'
  selectedDifficulty.value = 'all'
}

const openDetail = async (historyId: string): Promise<void> => {
  // Router定数と同じhistoryId param名で詳細URLを組み立てる。
  console.log("buildHistoryDetailPath(historyId", buildHistoryDetailPath(historyId))
  await router.push(buildHistoryDetailPath(historyId))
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

// フィルター変更後に範囲外のページを表示しないよう、常に先頭へ戻す。
watch([selectedPeriod, selectedTheme, selectedDifficulty], () => {
  currentPage.value = 1
})

watch(totalPages, (newTotalPages) => {
  if (currentPage.value > newTotalPages) {
    currentPage.value = newTotalPages
  }
})

onMounted(async () => {
  // 履歴一覧はStoreへ取得を依頼し、現在問題は互換履歴のラベル・絞り込み用に準備する。
  historyStore.reload()
  errorMessage.value = ''

  try {
    // 現在カタログが取得できなくても、スナップショット付き履歴はStore内に保持される。
    await quizStore.ensureQuestionsLoaded()
  } catch (error) {
    console.error('[HistoryView] 問題データの読み込みに失敗しました。', error)

    errorMessage.value = '問題データを読み込めませんでした。'
  }
})
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-280">
      <!-- ページヘッダー -->
      <header class="mb-7 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader title="学習履歴" description="過去の学習結果を一覧で確認できます。" />
        <WeeklyAnswerCountCard :count="156" />
      </header>

      <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <!-- フィルター -->
        <div
          class="grid gap-4 border-b border-slate-200 p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end md:p-6"
        >
          <label class="block">
            <span class="mb-2 block text-sm font-bold text-slate-800"> 期間 </span>

            <div class="relative">
              <select
                v-model="selectedPeriod"
                class="min-h-12 w-full appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 font-medium text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              >
                <option v-for="option in periodOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>

              <svg
                viewBox="0 0 24 24"
                fill="none"
                class="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-600"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </label>

          <label class="block">
            <span class="mb-2 block text-sm font-bold text-slate-800"> テーマ </span>

            <div class="relative">
              <select
                v-model="selectedTheme"
                class="min-h-12 w-full appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 font-medium text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              >
                <option v-for="option in themeOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>

              <svg
                viewBox="0 0 24 24"
                fill="none"
                class="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-600"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </label>

          <label class="block">
            <span class="mb-2 block text-sm font-bold text-slate-800"> 難易度 </span>

            <div class="relative">
              <select
                v-model="selectedDifficulty"
                class="min-h-12 w-full appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 font-medium text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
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
                class="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-600"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </label>

          <button
            type="button"
            class="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-400 bg-white px-5 font-bold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 focus:ring-offset-2"
            @click="resetFilters"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              class="size-5"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 3v6h6" />
            </svg>

            フィルターをリセット
          </button>
        </div>

        <!-- 絞り込み結果サマリー -->
        <div class="px-5 md:px-6">
          <div
            class="flex flex-col items-center gap-4 rounded-xl px-5 py-4 sm:flex-row sm:gap-12"
          >
            <div class="flex items-center gap-3">
              <span class="font-bold text-slate-700"> 履歴件数 </span>

              <strong class="mb-0.5 text-2xl font-black">
                {{ historyCount }}
              </strong>

              <span class="font-bold text-slate-700"> 件 </span>
            </div>

            <div class="flex items-center gap-3">
              <span class="font-bold text-slate-700"> 合計回答数 </span>

              <strong class="mb-0.5 text-2xl font-black">
                {{ totalAnswerCount }}
              </strong>

              <span class="font-bold text-slate-700"> 問 </span>
            </div>
          </div>
        </div>

        <p
          v-if="errorMessage"
          class="mx-5 mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 md:mx-6"
        >
          {{ errorMessage }}
        </p>

        <div v-if="quizStore.isLoading" class="p-12 text-center">
          <div
            class="mx-auto size-9 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600"
          />

          <p class="mt-4 font-bold text-slate-600">学習履歴を読み込んでいます</p>
        </div>

        <EmptyState
          v-else-if="filteredHistories.length === 0"
          class="m-5 md:m-6"
          title="条件に一致する学習履歴はありません"
          description="期間、テーマ、難易度の条件を変更してください。"
        />

        <!-- PC用テーブル -->
        <div v-else class="mt-5 hidden overflow-x-auto px-5 md:block md:px-6">
          <table class="w-full border-collapse">
            <thead>
              <tr class="border-b border-slate-200">
                <th class="px-3 py-3 text-left text-sm font-black text-slate-700">日時 ↓</th>

                <th class="px-3 py-3 text-left text-sm font-black text-slate-700">テーマ</th>

                <th class="px-3 py-3 text-center text-sm font-black text-slate-700">出題数</th>

                <th class="px-3 py-3 text-center text-sm font-black text-slate-700">正答率</th>

                <th class="px-3 py-3 text-center text-sm font-black text-slate-700">アクション</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="history in paginatedHistories"
                :key="history.id"
                class="border-b border-slate-200 last:border-b-0 hover:bg-slate-50"
              >
                <td class="whitespace-nowrap px-3 py-4 font-medium text-slate-800">
                  {{ formatHistoryDateTime(history.completedAt) }}
                </td>

                <td class="px-3 py-4 font-medium text-slate-800">
                  {{ getHistoryThemeLabel(history, questionMap) }}
                </td>

                <td class="px-3 py-4 text-center font-medium text-slate-800">
                  {{ history.questionCount }}問
                </td>

                <td class="px-3 py-4 text-center font-medium text-slate-800">
                  {{ history.correctRate }}%
                </td>

                <td class="px-3 py-4 text-center">
                  <button
                    type="button"
                    class="inline-flex min-h-9 items-center justify-center rounded-lg border border-emerald-600 bg-white px-5 text-sm font-bold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
                    @click="openDetail(history.id)"
                  >
                    詳細
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- スマートフォン用カード -->
        <div
          v-if="!quizStore.isLoading && filteredHistories.length > 0"
          class="mt-5 space-y-3 px-5 md:hidden"
        >
          <article
            v-for="history in paginatedHistories"
            :key="history.id"
            class="rounded-xl border border-slate-200 p-4"
          >
            <p class="font-black text-slate-900">
              {{ formatHistoryDateTime(history.completedAt) }}
            </p>

            <p class="mt-2 font-medium text-slate-700">
              {{ getHistoryThemeLabel(history, questionMap) }}
            </p>

            <div class="mt-3 flex items-center gap-5 text-sm">
              <span>
                出題数
                <strong> {{ history.questionCount }}問 </strong>
              </span>

              <span>
                正答率
                <strong> {{ history.correctRate }}% </strong>
              </span>
            </div>

            <button
              type="button"
              class="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-emerald-600 font-bold text-emerald-700"
              @click="openDetail(history.id)"
            >
              詳細
            </button>
          </article>
        </div>

        <!-- ページネーション -->
        <nav
          v-if="filteredHistories.length > PAGE_SIZE"
          class="flex items-center justify-center gap-8 px-6 py-6"
          aria-label="学習履歴のページ切り替え"
        >
          <button
            type="button"
            :disabled="currentPage === 1"
            class="inline-flex min-h-12 min-w-30 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            @click="goToPreviousPage"
          >
            前へ
          </button>

          <p class="min-w-16 text-center text-lg font-black text-slate-900">
            {{ currentPage }}
            /
            {{ totalPages }}
          </p>

          <button
            type="button"
            :disabled="currentPage === totalPages"
            class="inline-flex min-h-12 min-w-30 items-center justify-center rounded-xl border border-emerald-700 bg-white px-5 font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
            @click="goToNextPage"
          >
            次へ
          </button>
        </nav>

        <div v-else-if="filteredHistories.length > 0" class="h-6" />
      </section>
    </div>
  </AppLayout>
</template>
