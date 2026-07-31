<script setup lang="ts">
import BookmarkButton from '@/components/bookmark/BookmarkButton.vue'
import AppLoginButton from '@/components/layout/AppLoginButton.vue'
import { useQuizSessionExit } from '@/composables/useQuizSessionExit'
import { useAuthStore } from '@/stores/authStore'
import { useQuizStore } from '@/stores/quizStore'

const authStore = useAuthStore()
const quizStore = useQuizStore()
const { exitQuiz } = useQuizSessionExit()
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b border-app-border bg-app-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden"
  >
    <div class="mx-auto grid h-16 w-full max-w-lg grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
      <button
        type="button"
        class="min-h-11 w-fit rounded-xl border border-slate-300 bg-app-surface px-4 text-sm font-bold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        @click="exitQuiz"
      >
        終了
      </button>

      <p class="whitespace-nowrap text-sm font-black text-app-text sm:text-base" aria-live="polite">
        問題 {{ quizStore.currentNumber }} / {{ quizStore.totalQuestionCount }}
      </p>

      <div class="justify-self-end">
        <BookmarkButton
          v-if="authStore.isAuthenticated && quizStore.currentQuestion"
          :question-id="quizStore.currentQuestion.id"
          icon-only
        />
        <AppLoginButton v-else-if="!authStore.isAuthenticated" />
      </div>
    </div>
  </header>
</template>
