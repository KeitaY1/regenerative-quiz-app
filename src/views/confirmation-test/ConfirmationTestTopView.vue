<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '@/components/common/AppAlert.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import {
  ROUTES,
  buildConfirmationTestAttemptPath,
  buildConfirmationTestResultPath,
} from '@/router/routes'
import { useConfirmationTestStore } from '@/stores/confirmationTestStore'

const router = useRouter()
const store = useConfirmationTestStore()

const stateLabel = computed(
  () =>
    ({
      not_started: '未受験',
      in_progress: '受験中',
      submitted: '受験済み',
    })[store.overview?.state ?? 'not_started'],
)

const stateDescription = computed(() => {
  if (store.overview?.state === 'in_progress') {
    return `${store.overview.answeredCount}問まで回答済みです。前回の続きから再開できます。`
  }
  if (store.overview?.state === 'submitted') {
    return '今週の確認テストは提出済みです。結果と全問題の解説を確認できます。'
  }
  return '通常クイズで学んだ内容がどのくらい定着しているかを確認しましょう。'
})

const primaryLabel = computed(() => {
  if (store.overview?.state === 'in_progress') return '確認テストを再開する'
  if (store.overview?.state === 'submitted') return '結果を確認する'
  return '確認テストを開始する'
})

const formatDate = (input: string | null): string => {
  if (!input) return '—'
  const date = new Date(input)
  return Number.isNaN(date.getTime())
    ? '日時不明'
    : new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric' }).format(date)
}
const formatExclusiveEndDate = (input: string): string => {
  const end = new Date(input)
  return formatDate(Number.isNaN(end.getTime()) ? input : new Date(end.getTime() - 1).toISOString())
}

const handlePrimaryAction = async (): Promise<void> => {
  try {
    const overview = store.overview
    if (!overview) return
    if (overview.state === 'submitted' && overview.attemptId) {
      await router.push(buildConfirmationTestResultPath(overview.attemptId))
      return
    }
    if (overview.state === 'in_progress' && overview.attemptId) {
      await router.push(buildConfirmationTestAttemptPath(overview.attemptId))
      return
    }

    const response = await store.startAttempt()
    await router.push(
      response.status === 'submitted'
        ? buildConfirmationTestResultPath(response.attemptId)
        : buildConfirmationTestAttemptPath(response.attemptId),
    )
  } catch {
    // 利用者向けメッセージは専用Storeへ保持し、同じ操作を再試行できる状態を維持する。
  }
}

onMounted(() => void store.loadOverview().catch(() => undefined))
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="確認テスト"
        description="週に一度、現在の理解度を確認するためのテストです。"
      />

      <AppLoadingState
        v-if="store.overviewStatus === 'loading'"
        message="今週の確認テストを準備しています..."
      />
      <AppAlert v-else-if="store.overviewStatus === 'error'">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ store.errorMessage }}</span>
          <AppButton size="sm" variant="secondary" @click="store.loadOverview()">再試行</AppButton>
        </div>
      </AppAlert>

      <template v-else-if="store.overview">
        <AppAlert v-if="store.attemptStatus === 'error'" class="mb-4">
          {{ store.errorMessage }}
        </AppAlert>

        <section class="app-card overflow-hidden">
          <div class="border-b border-app-border bg-slate-50/70 px-5 py-5 sm:px-7">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-xl font-black text-app-text sm:text-2xl">今週の確認テスト</h2>
              <AppBadge :tone="store.overview.state === 'submitted' ? 'green' : 'slate'">
                {{ stateLabel }}
              </AppBadge>
            </div>
            <p class="mt-2 text-sm font-medium text-app-muted">
              受験期間 {{ formatDate(store.overview.startsAt) }}〜{{
                formatExclusiveEndDate(store.overview.endsAt)
              }}
            </p>
          </div>

          <div class="space-y-6 px-5 py-6 sm:px-7">
            <p class="app-body-text">{{ stateDescription }}</p>

            <div
              v-if="store.overview.currentResult"
              class="grid grid-cols-2 rounded-xl border border-teal-200 bg-primary-light p-4 text-center"
            >
              <div class="border-r border-teal-200">
                <span class="block text-sm font-bold text-app-muted">確認テスト正答率</span>
                <strong class="text-2xl text-primary"
                  >{{ store.overview.currentResult.correctRate }}%</strong
                >
              </div>
              <div>
                <span class="block text-sm font-bold text-app-muted">正解数</span>
                <strong class="text-2xl text-primary"
                  >{{ store.overview.currentResult.correctCount }} /
                  {{ store.overview.currentResult.questionCount }}</strong
                >
              </div>
            </div>

            <div
              v-if="store.overview.state !== 'submitted'"
              class="rounded-xl border border-amber-200 bg-amber-50 p-4"
            >
              <h3 class="font-black text-amber-950">受験時の注意事項</h3>
              <ul
                class="mt-2 list-disc space-y-1 pl-5 text-sm font-medium leading-6 text-amber-950"
              >
                <li>受験中は正解や解説を表示しません。</li>
                <li>すべて回答したあと、ご自身で提出してください。</li>
                <li>提出後は回答の変更や再受験はできません。</li>
              </ul>
            </div>

            <div class="flex justify-end">
              <AppButton
                size="lg"
                :loading="store.attemptStatus === 'loading'"
                @click="handlePrimaryAction"
              >
                {{ primaryLabel }}
              </AppButton>
            </div>
          </div>
        </section>

        <section class="app-card overflow-hidden">
          <header
            class="flex items-center justify-between gap-4 border-b border-app-border px-5 py-4 sm:px-6"
          >
            <h2 class="app-section-title">これまでの確認テスト結果</h2>
            <RouterLink
              :to="ROUTES.LEARNING_HISTORY"
              class="text-sm font-bold text-primary hover:underline"
            >
              すべての結果を見る
            </RouterLink>
          </header>
          <div v-if="store.overview.recentResults.length" class="divide-y divide-app-border">
            <button
              v-for="recent in store.overview.recentResults"
              :key="recent.attemptId"
              type="button"
              class="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:px-6"
              @click="router.push(buildConfirmationTestResultPath(recent.attemptId))"
            >
              <span
                ><strong>{{ recent.weekKey }}週</strong
                ><small class="mt-1 block text-app-muted"
                  >{{ formatDate(recent.submittedAt) }} 提出</small
                ></span
              >
              <span class="text-right"
                ><strong class="text-xl text-primary">{{ recent.correctRate }}%</strong
                ><small class="block text-app-muted"
                  >{{ recent.correctCount }} / {{ recent.questionCount }}</small
                ></span
              >
            </button>
          </div>
          <p v-else class="px-5 py-8 text-center app-body-text">
            提出済みの確認テストはまだありません。
          </p>
        </section>
      </template>
    </div>
  </AppLayout>
</template>
