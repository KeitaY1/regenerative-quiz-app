<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '@/components/common/AppAlert.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'
import { CATEGORY_LABELS } from '@/constants/quiz'
import { buildConfirmationTestResultPath, buildHistoryDetailPath } from '@/router/routes'
import { useLearningHistoryStore } from '@/stores/learningHistoryStore'
import type { LearningHistoryItem, LearningHistoryKindFilter } from '@/types/learningHistory'
import type { QuestionCategory } from '@/types/question'

const PAGE_SIZE = 10
type PeriodFilter = '7days' | '30days' | 'all'

const router = useRouter()
const store = useLearningHistoryStore()
const selectedPeriod = ref<PeriodFilter>('30days')
const selectedCategory = ref<QuestionCategory | 'all'>('all')
const selectedKind = ref<LearningHistoryKindFilter>('all')
const currentPage = ref(1)

const isInPeriod = (item: LearningHistoryItem): boolean => {
  if (selectedPeriod.value === 'all') return true
  const date = new Date(item.completedAt)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (selectedPeriod.value === '7days' ? 6 : 29))
  return !Number.isNaN(date.getTime()) && date >= start
}
const filteredItems = computed(() =>
  store.items.filter(
    (item) =>
      isInPeriod(item) &&
      (selectedKind.value === 'all' || item.kind === selectedKind.value) &&
      (selectedCategory.value === 'all' || item.categories.includes(selectedCategory.value)),
  ),
)
const quizAnswerCount = computed(() =>
  filteredItems.value
    .filter((item) => item.kind === 'quiz')
    .reduce((sum, item) => sum + item.questionCount, 0),
)
const confirmationCount = computed(
  () => filteredItems.value.filter((item) => item.kind === 'confirmation_test').length,
)
const totalPages = computed(() => Math.max(1, Math.ceil(filteredItems.value.length / PAGE_SIZE)))
const pageItems = computed(() =>
  filteredItems.value.slice((currentPage.value - 1) * PAGE_SIZE, currentPage.value * PAGE_SIZE),
)

const categoryLabel = (item: LearningHistoryItem): string => {
  return item.categories.length === 1 ? CATEGORY_LABELS[item.categories[0]] : '全カテゴリ'
}
const kindLabel = (item: LearningHistoryItem): string => {
  if (item.kind === 'confirmation_test') return '確認テスト'
  return { normal: '通常クイズ', review: '復習クイズ', mistake_review: '間違い復習' }[item.mode]
}
const formatDate = (input: string): string => {
  const date = new Date(input)
  return Number.isNaN(date.getTime())
    ? '日時不明'
    : new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}
const openDetail = async (item: LearningHistoryItem): Promise<void> => {
  await router.push(
    item.kind === 'confirmation_test'
      ? buildConfirmationTestResultPath(item.id)
      : buildHistoryDetailPath(item.id),
  )
}
const resetFilters = (): void => {
  selectedPeriod.value = '30days'
  selectedCategory.value = 'all'
  selectedKind.value = 'all'
}

watch([selectedPeriod, selectedCategory, selectedKind], () => {
  currentPage.value = 1
})
watch(totalPages, (total) => {
  if (currentPage.value > total) currentPage.value = total
})
onMounted(() => void store.reload().catch(() => undefined))
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-280">
      <header class="mb-7 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader
          title="学習履歴"
          description="通常クイズと提出済みの確認テストを一覧で確認できます。"
        />
        <WeeklyAnswerCountCard class="w-full sm:w-auto" />
      </header>

      <section class="app-card overflow-hidden">
        <div
          class="grid gap-4 border-b border-app-border p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end md:p-6"
        >
          <label
            ><span class="mb-2 block text-sm font-bold">期間</span
            ><select v-model="selectedPeriod" class="app-select">
              <option value="7days">直近7日</option>
              <option value="30days">直近30日</option>
              <option value="all">すべて</option>
            </select></label
          >
          <label
            ><span class="mb-2 block text-sm font-bold">種別</span
            ><select v-model="selectedKind" class="app-select">
              <option value="all">すべて</option>
              <option value="quiz">通常クイズ</option>
              <option value="confirmation_test">確認テスト</option>
            </select></label
          >
          <label
            ><span class="mb-2 block text-sm font-bold">学習カテゴリ</span
            ><select v-model="selectedCategory" class="app-select">
              <option value="all">全カテゴリ</option>
              <option
                v-for="(label, category) in CATEGORY_LABELS"
                :key="category"
                :value="category"
              >
                {{ label }}
              </option>
            </select></label
          >
          <AppButton variant="ghost" @click="resetFilters">リセット</AppButton>
        </div>

        <div class="grid grid-cols-3 border-b border-app-border bg-slate-50/70 text-center">
          <div class="border-r border-app-border px-2 py-4">
            <span class="block text-xs font-bold text-app-muted sm:text-sm">履歴件数</span
            ><strong class="text-2xl">{{ filteredItems.length }}</strong
            ><span class="ml-1 font-bold text-app-muted">件</span>
          </div>
          <div class="border-r border-app-border px-2 py-4">
            <span class="block text-xs font-bold text-app-muted sm:text-sm">通常クイズ回答数</span
            ><strong class="text-2xl">{{ quizAnswerCount }}</strong
            ><span class="ml-1 font-bold text-app-muted">問</span>
          </div>
          <div class="px-2 py-4">
            <span class="block text-xs font-bold text-app-muted sm:text-sm">確認テスト受験回数</span
            ><strong class="text-2xl">{{ confirmationCount }}</strong
            ><span class="ml-1 font-bold text-app-muted">回</span>
          </div>
        </div>

        <AppAlert v-if="store.errorMessage" class="m-5">{{ store.errorMessage }}</AppAlert>
        <AppLoadingState
          v-if="store.isLoading"
          class="m-5 min-h-64"
          message="学習履歴を読み込んでいます"
        />
        <EmptyState
          v-else-if="!store.errorMessage && filteredItems.length === 0"
          class="m-5"
          title="条件に一致する学習履歴はありません"
        />

        <div v-else-if="!store.errorMessage">
          <div class="hidden overflow-x-auto px-5 pt-5 lg:block lg:px-6">
            <table class="w-full border-collapse border border-slate-300">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50">
                  <th class="px-3 py-3 text-left text-sm font-black text-slate-700">日時 ↓</th>
                  <th class="px-3 py-3 text-left text-sm font-black text-slate-700">種別</th>
                  <th class="px-3 py-3 text-left text-sm font-black text-slate-700">カテゴリ</th>
                  <th class="px-3 py-3 text-center text-sm font-black text-slate-700">出題数</th>
                  <th class="px-3 py-3 text-center text-sm font-black text-slate-700">正答率</th>
                  <th class="px-3 py-3 text-center text-sm font-black text-slate-700">
                    アクション
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in pageItems"
                  :key="`${item.kind}:${item.id}`"
                  class="border-b border-slate-200 last:border-b-0 hover:bg-slate-50"
                >
                  <td class="whitespace-nowrap px-3 py-4 font-medium text-slate-800">
                    {{ formatDate(item.completedAt) }}
                  </td>
                  <td class="px-3 py-4">
                    <AppBadge :tone="item.kind === 'confirmation_test' ? 'green' : 'slate'">{{
                      kindLabel(item)
                    }}</AppBadge>
                  </td>
                  <td class="px-3 py-4 font-medium text-slate-800">{{ categoryLabel(item) }}</td>
                  <td class="px-3 py-4 text-center font-medium text-slate-800">
                    {{ item.questionCount }}問
                  </td>
                  <td class="px-3 py-4 text-center font-medium text-slate-800">
                    {{ item.correctRate }}%
                  </td>
                  <td class="px-3 py-4 text-center">
                    <AppButton variant="secondary" size="sm" @click="openDetail(item)"
                      >詳細</AppButton
                    >
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="space-y-3 px-5 pt-5 lg:hidden">
            <article
              v-for="item in pageItems"
              :key="`${item.kind}:${item.id}`"
              class="rounded-xl border border-slate-300 p-4"
            >
              <div class="flex flex-wrap items-center gap-2">
                <AppBadge :tone="item.kind === 'confirmation_test' ? 'green' : 'slate'">{{
                  kindLabel(item)
                }}</AppBadge>
                <h2 class="font-black text-slate-900">{{ categoryLabel(item) }}</h2>
              </div>
              <p class="mt-2 text-sm font-medium text-app-muted">
                {{ formatDate(item.completedAt) }}
              </p>
              <div class="mt-3 flex items-center gap-5 text-sm">
                <span
                  >出題数 <strong>{{ item.questionCount }}問</strong></span
                ><span
                  >正答率 <strong>{{ item.correctRate }}%</strong></span
                >
              </div>
              <AppButton variant="secondary" class="mt-4 w-full" @click="openDetail(item)"
                >詳細</AppButton
              >
            </article>
          </div>
        </div>

        <nav
          v-if="filteredItems.length > PAGE_SIZE"
          class="flex items-center justify-center gap-5 p-5"
          aria-label="学習履歴のページ切り替え"
        >
          <AppButton variant="secondary" :disabled="currentPage === 1" @click="currentPage -= 1"
            >前へ</AppButton
          >
          <strong>{{ currentPage }} / {{ totalPages }}</strong>
          <AppButton
            variant="secondary"
            :disabled="currentPage === totalPages"
            @click="currentPage += 1"
            >次へ</AppButton
          >
        </nav>
      </section>
    </div>
  </AppLayout>
</template>
