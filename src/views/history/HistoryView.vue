<script setup lang="ts">
/*
 * 学習履歴を期間・テーマ・難易度で絞り込み、一覧と集計値を表示する画面。
 * 履歴はHistory Store、スナップショットの解決と集計はhistoryServiceへ委譲する。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppButton from '@/components/common/AppButton.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
import { DIFFICULTY_LABELS, THEME_LABELS } from '@/constants/quiz'
import { buildHistoryDetailPath } from '@/router/routes'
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

// 履歴本体と互換履歴の補完用カタログが揃うまで、一覧の空状態を確定させない。
const isPageLoading = computed(() => {
  return historyStore.isLoading || quizStore.isLoading
})

const pageErrorMessage = computed(() => {
  return errorMessage.value || historyStore.errorMessage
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
  console.log('buildHistoryDetailPath(historyId', buildHistoryDetailPath(historyId))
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
        <WeeklyAnswerCountCard :count="156" class="w-full sm:w-auto" />
      </header>

      <section class="app-card overflow-hidden">
        <!-- フィルター -->
        <div
          class="grid gap-4 border-b border-slate-200 p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end md:p-6"
        >
          <label class="block">
            <span class="mb-2 block text-sm font-bold text-slate-800"> 期間 </span>

            <div class="relative">
              <select v-model="selectedPeriod" class="app-select font-medium">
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
              <select v-model="selectedTheme" class="app-select font-medium">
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
              <select v-model="selectedDifficulty" class="app-select font-medium">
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

          <AppButton variant="ghost" @click="resetFilters">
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
          </AppButton>
        </div>

        <!-- 絞り込み結果サマリー -->
        <div class="grid grid-cols-2 border-b border-app-border bg-slate-50/70">
          <div class="border-r border-app-border px-4 py-4 text-center sm:px-6">
            <span class="block text-sm font-bold text-app-muted"> 履歴件数 </span>

            <div class="mt-1 flex items-baseline justify-center gap-1.5">
              <strong class="text-2xl font-black text-app-text">
                {{ historyCount }}
              </strong>

              <span class="font-bold text-app-muted"> 件 </span>
            </div>
          </div>

          <div class="px-4 py-4 text-center sm:px-6">
            <span class="block text-sm font-bold text-app-muted"> 合計回答数 </span>

            <div class="mt-1 flex items-baseline justify-center gap-1.5">
              <strong class="text-2xl font-black text-app-text">
                {{ totalAnswerCount }}
              </strong>

              <span class="font-bold text-app-muted"> 問 </span>
            </div>
          </div>
        </div>

        <AppAlert v-if="pageErrorMessage" class="mx-5 mt-5 md:mx-6">
          {{ pageErrorMessage }}
        </AppAlert>

        <AppLoadingState
          v-if="isPageLoading"
          class="m-5 min-h-64 md:m-6"
          message="学習履歴を読み込んでいます"
        />

        <EmptyState
          v-else-if="!pageErrorMessage && filteredHistories.length === 0"
          class="m-5 md:m-6"
          title="条件に一致する学習履歴はありません"
          :description="
            historyStore.histories.length === 0
              ? ''
              : '期間、テーマ、難易度の条件を変更してください。'
          "
        />

        <!-- PC用テーブル -->
        <div
          v-else-if="filteredHistories.length > 0"
          class="hidden overflow-x-auto px-5 pt-5 lg:block lg:px-6"
        >
          <table class="w-full border-collapse border border-slate-300">
            <thead>
              <tr class="border-b border-slate-200 bg-slate-50">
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
                  <AppButton variant="secondary" size="sm" @click="openDetail(history.id)">
                    詳細
                  </AppButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- スマートフォン用カード -->
        <div
          v-if="!isPageLoading && filteredHistories.length > 0"
          class="space-y-3 px-5 pt-5 lg:hidden"
        >
          <article
            v-for="history in paginatedHistories"
            :key="history.id"
            class="rounded-xl border border-slate-300 p-4"
          >
            <h2 class="font-black leading-7 text-slate-900">
              {{ getHistoryThemeLabel(history, questionMap) }}
            </h2>

            <p class="mt-1 text-sm font-medium text-app-muted">
              {{ formatHistoryDateTime(history.completedAt) }}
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

            <AppButton variant="secondary" class="mt-4 w-full" @click="openDetail(history.id)">
              詳細
            </AppButton>
          </article>
        </div>

        <!-- ページネーション -->
        <nav
          v-if="filteredHistories.length > PAGE_SIZE"
          class="flex items-center justify-center gap-3 px-4 py-6 sm:gap-8 sm:px-6"
          aria-label="学習履歴のページ切り替え"
        >
          <AppButton
            variant="secondary"
            :disabled="currentPage === 1"
            class="min-w-22 sm:min-w-30"
            @click="goToPreviousPage"
          >
            前へ
          </AppButton>

          <p
            class="min-w-12 text-center font-black text-slate-900 sm:min-w-16 sm:text-lg"
            aria-live="polite"
          >
            {{ currentPage }}
            /
            {{ totalPages }}
          </p>

          <AppButton
            variant="secondary"
            :disabled="currentPage === totalPages"
            class="min-w-22 sm:min-w-30"
            @click="goToNextPage"
          >
            次へ
          </AppButton>
        </nav>

        <div v-else-if="filteredHistories.length > 0" class="h-6" />
      </section>
    </div>
  </AppLayout>
</template>
