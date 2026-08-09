<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '@/components/common/AppAlert.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
import AppModal from '@/components/common/AppModal.vue'
import AppProgressBar from '@/components/common/AppProgressBar.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import QuizChoiceList from '@/components/quiz/QuizChoiceList.vue'
import { CATEGORY_LABELS } from '@/constants/quiz'
import { ROUTES, buildConfirmationTestResultPath } from '@/router/routes'
import { ApiError } from '@/services/api/apiClient'
import { createDisplayChoices } from '@/services/quiz/choiceOrderService'
import { useConfirmationTestStore } from '@/stores/confirmationTestStore'

const props = defineProps<{ attemptId: string }>()
const router = useRouter()
const store = useConfirmationTestStore()
const currentIndex = ref(0)
const isSubmitModalOpen = ref(false)
const isSubmitting = ref(false)

const attempt = computed(() => store.currentAttempt)
const currentQuestion = computed(() => attempt.value?.questions[currentIndex.value] ?? null)
const unansweredQuestions = computed(() => {
  return (
    attempt.value?.questions.filter(
      (question) => store.persistedAnswers[question.id] === undefined,
    ) ?? []
  )
})
const displayChoices = computed(() => {
  const question = currentQuestion.value
  const currentAttempt = attempt.value
  if (!question || !currentAttempt) return []
  return createDisplayChoices({
    attemptId: currentAttempt.attemptId,
    questionIdentity: `${question.questionId}:${question.revisionId}`,
    choices: question.choices,
    choiceOrderVersion: currentAttempt.choiceOrderVersion,
  })
})
const currentSaveStatus = computed(() => {
  const question = currentQuestion.value
  return question ? (store.saveStatuses[question.id] ?? 'idle') : 'idle'
})
const isInteractionLocked = computed(
  () => isSubmitting.value || store.submitStatus === 'loading',
)
const saveStatusLabel = computed(
  () =>
    ({
      idle: '未回答',
      saving: '保存中...',
      saved: '保存済み',
      error: '保存に失敗しました',
    })[currentSaveStatus.value],
)

const moveTo = (index: number): void => {
  if (!attempt.value || isInteractionLocked.value) return
  currentIndex.value = Math.max(0, Math.min(index, attempt.value.questions.length - 1))
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const moveToFirstUnanswered = (): void => {
  if (isInteractionLocked.value) return
  const question = unansweredQuestions.value[0]
  const index = attempt.value?.questions.findIndex((entry) => entry.id === question?.id) ?? -1
  if (index >= 0) moveTo(index)
}

const handleSelect = (originalIndex: number): void => {
  const question = currentQuestion.value
  if (!question || isInteractionLocked.value) return
  void store.saveAnswer(question.id, originalIndex).catch(() => undefined)
}

const openSubmitModal = (): void => {
  if (!store.canSubmit || isInteractionLocked.value) return
  isSubmitModalOpen.value = true
}

const closeSubmitModal = (): void => {
  if (isInteractionLocked.value) return
  isSubmitModalOpen.value = false
}

const handleSubmit = async (): Promise<void> => {
  if (isInteractionLocked.value) return
  isSubmitting.value = true
  try {
    const result = await store.submit()
    isSubmitModalOpen.value = false
    await router.replace(buildConfirmationTestResultPath(result.attemptId))
  } catch {
    isSubmitModalOpen.value = false
    isSubmitting.value = false
  }
}

onMounted(async () => {
  try {
    await store.loadAttempt(props.attemptId)
    const firstUnansweredIndex = store.currentAttempt?.questions.findIndex(
      (question) => store.persistedAnswers[question.id] === undefined,
    )
    if (typeof firstUnansweredIndex === 'number' && firstUnansweredIndex >= 0) {
      currentIndex.value = firstUnansweredIndex
    }
  } catch (error) {
    if (error instanceof ApiError && error.code === 'ALREADY_SUBMITTED') {
      await router.replace(buildConfirmationTestResultPath(props.attemptId))
    }
  }
})
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-5xl">
      <AppLoadingState
        v-if="store.attemptStatus === 'loading'"
        message="確認テストを復元しています..."
      />

      <AppAlert
        v-else-if="store.attemptStatus === 'error'"
        :tone="store.isExpired ? 'warning' : 'error'"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ store.errorMessage }}</span>
          <AppButton
            size="sm"
            variant="secondary"
            @click="router.replace(ROUTES.CONFIRMATION_TEST)"
          >
            確認テストトップへ
          </AppButton>
        </div>
      </AppAlert>

      <template v-else-if="attempt && currentQuestion">
        <header class="mb-5 app-card p-4 sm:p-5">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p class="text-sm font-bold text-app-muted">今週の確認テスト</p>
              <h1 class="mt-1 text-xl font-black text-app-text sm:text-2xl">
                問題 {{ currentQuestion.order }} / {{ attempt.questionCount }}
              </h1>
            </div>
            <div class="text-right text-sm font-bold text-app-muted">
              <span>回答済み {{ store.persistedAnsweredCount }}</span>
              <span class="mx-2" aria-hidden="true">/</span>
              <span>未回答 {{ unansweredQuestions.length }}</span>
            </div>
          </div>
          <AppProgressBar
            class="mt-4"
            :value="store.persistedAnsweredCount"
            :max="attempt.questionCount"
          />
        </header>

        <AppAlert v-if="store.errorMessage && store.submitStatus === 'error'" class="mb-4">
          {{ store.errorMessage }}
        </AppAlert>

        <div class="space-y-5" :aria-busy="isInteractionLocked">
          <section class="app-card overflow-hidden">
            <div class="border-b border-app-border px-5 py-5 sm:px-7 sm:py-6">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <AppBadge>{{ CATEGORY_LABELS[currentQuestion.category] }}</AppBadge>
                <span
                  class="text-sm font-bold"
                  :class="currentSaveStatus === 'error' ? 'text-error' : 'text-app-muted'"
                  aria-live="polite"
                  >{{ saveStatusLabel }}</span
                >
              </div>
              <h2 class="mt-5 text-lg font-black leading-8 text-app-text sm:text-xl">
                {{ currentQuestion.question }}
              </h2>
            </div>

            <div class="px-5 py-5 sm:px-7 sm:py-6">
              <QuizChoiceList
                :choices="displayChoices"
                :selected-original-index="store.selectedAnswers[currentQuestion.id] ?? null"
                :readonly="isInteractionLocked"
                @select="handleSelect"
              />
              <AppAlert v-if="currentSaveStatus === 'error'" class="mt-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <span>{{ store.saveErrors[currentQuestion.id] }}</span>
                  <AppButton
                    size="sm"
                    variant="secondary"
                    :disabled="isInteractionLocked"
                    @click="store.retryAnswer(currentQuestion.id).catch(() => undefined)"
                  >
                    再保存
                  </AppButton>
                </div>
              </AppAlert>
            </div>

            <footer
              class="flex flex-wrap items-center justify-between gap-3 border-t border-app-border px-5 py-4 sm:px-7"
            >
              <AppButton
                variant="secondary"
                :disabled="isInteractionLocked || currentIndex === 0"
                @click="moveTo(currentIndex - 1)"
                >前の問題</AppButton
              >
              <AppButton
                v-if="currentIndex < attempt.questions.length - 1"
                :disabled="isInteractionLocked"
                @click="moveTo(currentIndex + 1)"
                >次の問題</AppButton
              >
              <AppButton
                v-else
                :disabled="!store.canSubmit || isInteractionLocked"
                @click="openSubmitModal"
                >提出へ進む</AppButton
              >
            </footer>
          </section>

          <section class="app-card p-4 sm:p-5" aria-label="回答一覧">
            <div class="flex items-center justify-between gap-3">
              <h2 class="font-black text-app-text">回答一覧</h2>
              <button
                v-if="unansweredQuestions.length"
                type="button"
                :disabled="isInteractionLocked"
                class="min-h-11 rounded-lg px-2 text-xs font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
                @click="moveToFirstUnanswered"
              >
                最初の未回答へ
              </button>
            </div>
            <div class="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
              <button
                v-for="(question, index) in attempt.questions"
                :key="question.id"
                type="button"
                :disabled="isInteractionLocked"
                class="aspect-square min-h-11 w-full rounded-lg border text-sm font-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
                :class="[
                  index === currentIndex
                    ? 'border-primary ring-2 ring-primary'
                    : 'border-slate-300',
                  store.persistedAnswers[question.id] !== undefined
                    ? 'bg-primary-light text-primary'
                    : 'bg-white text-app-muted',
                  store.saveStatuses[question.id] === 'error'
                    ? 'border-error bg-error-light text-error'
                    : '',
                ]"
                :aria-label="`問題${question.order}、${store.persistedAnswers[question.id] === undefined ? '未回答' : '回答済み'}`"
                :aria-current="index === currentIndex ? 'step' : undefined"
                @click="moveTo(index)"
              >
                {{ question.order }}
              </button>
            </div>

            <div class="mt-5 space-y-3 border-t border-app-border pt-4">
              <AppButton
                variant="secondary"
                full-width
                :disabled="isInteractionLocked"
                @click="router.push(ROUTES.CONFIRMATION_TEST)"
                >中断する</AppButton
              >
              <AppButton
                full-width
                :disabled="!store.canSubmit || isInteractionLocked"
                @click="openSubmitModal"
                >確認して提出</AppButton
              >
              <p
                v-if="unansweredQuestions.length"
                class="text-center text-xs font-bold text-app-muted"
              >
                未回答が{{ unansweredQuestions.length }}問あります
              </p>
            </div>
          </section>
        </div>
      </template>
    </div>

    <AppModal
      :open="isSubmitModalOpen"
      title-id="confirmation-submit-title"
      size="md"
      :dismissible="!isInteractionLocked"
      @close="closeSubmitModal"
    >
      <template #header
        ><h2 id="confirmation-submit-title" class="text-xl font-black">
          確認テストを提出しますか？
        </h2></template
      >
      <p class="app-body-text">
        提出後は回答を変更できず、今週の確認テストを再受験することもできません。
      </p>
      <AppAlert tone="warning" class="mt-4"
        >50問すべての回答がサーバーへ保存済みであることを確認して提出します。</AppAlert
      >
      <template #footer>
        <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <AppButton
            variant="secondary"
            :disabled="isInteractionLocked"
            @click="closeSubmitModal"
            >戻って確認する</AppButton
          >
          <AppButton
            :disabled="isInteractionLocked"
            :loading="isInteractionLocked"
            loading-label="提出しています..."
            @click="handleSubmit"
            >提出する</AppButton
          >
        </div>
      </template>
    </AppModal>
  </AppLayout>
</template>
