<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAccordion from '@/components/common/AppAccordion.vue'
import AppAlert from '@/components/common/AppAlert.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
import AppProgressBar from '@/components/common/AppProgressBar.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import ConfirmationTestReviewItem from '@/components/confirmation-test/ConfirmationTestReviewItem.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { CATEGORY_LABELS } from '@/constants/quiz'
import { ROUTES } from '@/router/routes'
import { useConfirmationTestStore } from '@/stores/confirmationTestStore'
import type { QuestionCategory } from '@/types/question'

const props = defineProps<{ attemptId: string }>()
const router = useRouter()
const store = useConfirmationTestStore()
const openReviews = ref<Record<string, boolean>>({})
const result = computed(() => store.result)

const reviewCategory = async (category: QuestionCategory): Promise<void> => {
  await router.push({ path: ROUTES.HOME, query: { category } })
}

const formatWeek = (weekKey: string): string => weekKey.replace(/-/g, '/')

onMounted(() => void store.loadResult(props.attemptId).catch(() => undefined))
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-6xl space-y-6">
      <AppLoadingState
        v-if="store.resultStatus === 'loading'"
        message="確認テスト結果を集計しています..."
      />
      <AppAlert v-else-if="store.resultStatus === 'error'">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ store.errorMessage }}</span>
          <AppButton size="sm" variant="secondary" @click="store.loadResult(props.attemptId)"
            >再試行</AppButton
          >
        </div>
      </AppAlert>

      <template v-else-if="result">
        <PageHeader
          title="確認テスト結果"
          :description="`${formatWeek(result.weekKey)}週の結果です。`"
        />

        <section class="app-card overflow-hidden">
          <div class="grid items-center gap-6 px-5 py-7 sm:px-8 md:grid-cols-[15rem_1fr]">
            <div class="text-center">
              <p class="text-sm font-bold text-app-muted">確認テスト正答率</p>
              <strong class="mt-2 block text-5xl font-black text-primary"
                >{{ result.correctRate }}%</strong
              >
              <p class="mt-2 font-bold text-app-muted">
                {{ result.correctCount }} / {{ result.questionCount }}問正解
              </p>
            </div>
            <div>
              <h2 class="text-xl font-black text-app-text">カテゴリ別結果</h2>
              <div class="mt-4 space-y-4">
                <div v-for="stat in result.categoryStats" :key="stat.category">
                  <div class="mb-1.5 flex items-center justify-between gap-3 text-sm font-bold">
                    <span>{{ CATEGORY_LABELS[stat.category] }}</span>
                    <span
                      >{{ stat.correctCount }} / {{ stat.questionCount }}（{{
                        stat.correctRate
                      }}%）</span
                    >
                  </div>
                  <AppProgressBar :value="stat.correctCount" :max="stat.questionCount" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="app-card p-5 sm:p-6">
          <h2 class="app-section-title">復習のおすすめ</h2>
          <p v-if="result.weakCategories.length === 0" class="mt-3 app-body-text">
            全カテゴリで全問正解でした。通常クイズで引き続き知識を確認しましょう。
          </p>
          <div v-else class="mt-4 grid gap-3 sm:grid-cols-2">
            <button
              v-for="category in result.weakCategories"
              :key="category"
              type="button"
              class="rounded-xl border border-slate-300 p-4 text-left hover:border-primary hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="reviewCategory(category)"
            >
              <strong class="text-primary">{{ CATEGORY_LABELS[category] }}</strong>
              <span class="mt-1 block text-sm font-medium text-app-muted"
                >このカテゴリを通常クイズで復習する →</span
              >
            </button>
          </div>
        </section>

        <section class="app-card p-5 sm:p-6">
          <h2 class="app-section-title">最近の確認テスト正答率</h2>
          <div
            class="mt-5 flex h-44 items-end gap-3 overflow-x-auto pb-1"
            role="img"
            aria-label="最近の確認テスト正答率推移"
          >
            <div
              v-for="recent in [...result.recentResults].reverse()"
              :key="recent.attemptId"
              class="flex h-full min-w-20 flex-1 flex-col justify-end text-center"
            >
              <strong class="mb-2 text-sm">{{ recent.correctRate }}%</strong>
              <div
                class="mx-auto w-10 rounded-t-lg bg-primary"
                :style="{ height: `${Math.max(recent.correctRate, 4)}%` }"
              />
              <span class="mt-2 text-xs font-bold text-app-muted">{{
                recent.weekKey.slice(5)
              }}</span>
            </div>
          </div>
        </section>

        <section class="space-y-3">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 class="text-xl font-black text-app-text">提出後レビュー</h2>
              <p class="mt-1 text-sm text-app-muted">
                問題を開くと、回答・正解・解説を確認できます。
              </p>
            </div>
            <AppButton variant="secondary" @click="router.push(ROUTES.CONFIRMATION_TEST)"
              >確認テストトップへ</AppButton
            >
          </div>
          <AppAccordion
            v-for="question in result.questions"
            :key="question.confirmationTestQuestionId"
            v-model:open="openReviews[question.confirmationTestQuestionId]"
            :label="`問題${question.order} ${question.selectedAnswerIndex === question.answerIndex ? '○' : '×'} — ${CATEGORY_LABELS[question.category]}`"
            :control-id="`confirmation-review-${question.order}`"
          >
            <ConfirmationTestReviewItem
              :attempt-id="result.attemptId"
              :choice-order-version="result.choiceOrderVersion"
              :question="question"
            />
          </AppAccordion>
        </section>
      </template>
    </div>
  </AppLayout>
</template>
