<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '@/components/common/AppAlert.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppModal from '@/components/common/AppModal.vue'
import { getDifficultyFilterLabel, getThemeLabel } from '@/constants/quiz'
import { ROUTES } from '@/router/routes'
import { useQuizStore } from '@/stores/quizStore'

const router = useRouter()
const quizStore = useQuizStore()

const isProcessing = ref(false)

const snapshot = computed(() => quizStore.recoverableQuiz)

const themeLabel = computed(() => {
  return snapshot.value ? getThemeLabel(snapshot.value.session.config.theme) : ''
})

const difficultyLabel = computed(() => {
  return snapshot.value ? getDifficultyFilterLabel(snapshot.value.session.config.difficulty) : ''
})

const resumeQuiz = async (): Promise<void> => {
  if (isProcessing.value) {
    return
  }

  isProcessing.value = true

  try {
    const screen = quizStore.restoreInProgressQuiz()

    if (!screen) {
      await router.replace(ROUTES.QUIZ_START)
      return
    }

    await router.replace(screen === 'explanation' ? ROUTES.EXPLANATION : ROUTES.QUIZ)
  } finally {
    isProcessing.value = false
  }
}

const restartQuiz = async (): Promise<void> => {
  if (isProcessing.value) {
    return
  }

  isProcessing.value = true

  try {
    const started = await quizStore.restartInProgressQuiz()

    if (started) {
      await router.replace(ROUTES.QUIZ)
      return
    }

    if (!quizStore.isRecoveryPromptVisible) {
      await router.replace(ROUTES.QUIZ_START)
    }
  } finally {
    isProcessing.value = false
  }
}

const returnToQuizList = async (): Promise<void> => {
  if (isProcessing.value) {
    return
  }

  quizStore.dismissRecoveryPrompt()
  await router.replace(ROUTES.QUIZ_START)
}
</script>

<template>
  <AppModal
    :open="quizStore.isRecoveryPromptVisible && Boolean(snapshot)"
    title-id="quiz-resume-dialog-title"
    size="md"
    :dismissible="false"
  >
    <template #header>
      <div>
        <h2 id="quiz-resume-dialog-title" class="text-xl font-black text-app-heading sm:text-2xl">
          回答途中のクイズがあります
        </h2>

        <p class="mt-2 text-sm leading-6 text-app-muted sm:text-base">
          このタブに保存されている進行状況から再開できます。
        </p>
      </div>
    </template>

    <template v-if="snapshot">
      <AppAlert v-if="quizStore.errorMessage" class="mb-4">
        {{ quizStore.errorMessage }}
      </AppAlert>

      <dl class="divide-y divide-slate-200 rounded-xl border border-slate-300">
        <div class="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 px-4 py-3">
          <dt class="text-sm font-semibold text-slate-700">テーマ</dt>
          <dd class="min-w-0 wrap-break-word text-sm text-app-text">
            {{ themeLabel }}
          </dd>
        </div>

        <div class="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 px-4 py-3">
          <dt class="text-sm font-semibold text-slate-700">難易度</dt>
          <dd class="min-w-0 wrap-break-word text-sm text-app-text">
            {{ difficultyLabel }}
          </dd>
        </div>

        <div class="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 px-4 py-3">
          <dt class="text-sm font-semibold text-slate-700">出題数</dt>
          <dd class="text-sm text-app-text">{{ snapshot.session.questions.length }}問</dd>
        </div>

        <div class="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 px-4 py-3">
          <dt class="text-sm font-semibold text-slate-700">現在</dt>
          <dd class="text-sm text-app-text">
            問題 {{ snapshot.session.currentIndex + 1 }} /
            {{ snapshot.session.questions.length }}
          </dd>
        </div>
      </dl>

      <p class="mt-4 text-center text-sm leading-6 text-app-muted">
        ※ 再読み込み前の回答状況を復元します。
      </p>

      <div class="mt-5 grid gap-3 sm:grid-cols-2">
        <AppButton class="w-full" :disabled="isProcessing" @click="resumeQuiz">
          続きから再開
        </AppButton>

        <AppButton variant="secondary" class="w-full" :disabled="isProcessing" @click="restartQuiz">
          最初からやり直す
        </AppButton>
      </div>

      <div class="mt-3 text-center">
        <AppButton variant="ghost" :disabled="isProcessing" @click="returnToQuizList">
          クイズ一覧へ戻る
        </AppButton>
      </div>
    </template>
  </AppModal>
</template>
