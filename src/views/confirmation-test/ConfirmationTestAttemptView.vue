<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '@/components/common/AppAlert.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppLoadingState from '@/components/common/AppLoadingState.vue'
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
const isSubmitting = ref(false)

const attempt = computed(() => store.currentAttempt)
const currentQuestion = computed(() => attempt.value?.questions[currentIndex.value] ?? null)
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
  () => isSubmitting.value || store.submitStatus === 'loading' || store.isExpired,
)

const isNavigationLocked = computed(() => isSubmitting.value || store.submitStatus === 'loading')

const moveTo = (index: number): void => {
  if (!attempt.value || isInteractionLocked.value) return
  currentIndex.value = Math.max(0, Math.min(index, attempt.value.questions.length - 1))
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const handleSelect = (originalIndex: number): void => {
  const question = currentQuestion.value
  if (!question || isInteractionLocked.value) return
  void store.saveAnswer(question.id, originalIndex).catch(() => undefined)
}

const handleSubmit = async (): Promise<void> => {
  if (isInteractionLocked.value) return
  isSubmitting.value = true
  try {
    const result = await store.submit()
    await router.replace(buildConfirmationTestResultPath(result.attemptId))
  } catch {
    isSubmitting.value = false
  }
}

const nextUnansweredIndex = computed(() => {
  const questions = attempt.value?.questions ?? []

  return questions.findIndex(
    (question, index) =>
      index > currentIndex.value && store.persistedAnswers[question.id] === undefined,
  )
})

onMounted(async () => {
  try {
    await store.loadAttempt(props.attemptId)

    const questions = store.currentAttempt?.questions ?? []

    if (questions.length === 0) return

    const firstUnansweredIndex = questions.findIndex(
      (question) => store.persistedAnswers[question.id] === undefined,
    )

    currentIndex.value = firstUnansweredIndex >= 0 ? firstUnansweredIndex : questions.length - 1
  } catch (error) {
    if (error instanceof ApiError && error.code === 'ALREADY_SUBMITTED') {
      await router.replace(buildConfirmationTestResultPath(props.attemptId))
    }
  }
})

const handleNext = (): void => {
  if (nextUnansweredIndex.value < 0) return

  moveTo(nextUnansweredIndex.value)
}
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
          </div>
          <AppProgressBar
            class="mt-4"
            :value="currentQuestion.order"
            :max="attempt.questionCount"
          />
        </header>

        <AppAlert v-if="store.isExpired" tone="warning" class="mb-4">
          この確認テストの受験期間は終了しました。
          「中断する」から確認テストトップへ戻ってください。
        </AppAlert>

        <AppAlert v-else-if="store.errorMessage && store.submitStatus === 'error'" class="mb-4">
          {{ store.errorMessage }}
        </AppAlert>

        <div class="space-y-5" :aria-busy="isInteractionLocked">
          <section class="app-card overflow-hidden">
            <div class="border-b border-app-border px-5 py-5 sm:px-7 sm:py-6">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <AppBadge>{{ CATEGORY_LABELS[currentQuestion.category] }}</AppBadge>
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
                variant="ghost"
                :disabled="isNavigationLocked"
                @click="router.push(ROUTES.CONFIRMATION_TEST)"
              >
                中断する
              </AppButton>
              <AppButton
                v-if="nextUnansweredIndex >= 0"
                :disabled="isInteractionLocked || store.selectedAnswers[currentQuestion.id] == null"
                @click="handleNext"
              >
                次の問題
              </AppButton>

              <AppButton
                v-else
                :disabled="isInteractionLocked || store.selectedAnswers[currentQuestion.id] == null"
                loading-label="提出しています..."
                @click="handleSubmit"
              >
                確認テストを終了する
              </AppButton>
            </footer>
          </section>
        </div>
      </template>
    </div>
  </AppLayout>
</template>
