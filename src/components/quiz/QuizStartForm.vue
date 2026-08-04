<script setup lang="ts">
/* テーマ・出題数・難易度を1つのQuizStartConfigへまとめ、開始画面へ通知するフォーム。 */
import { reactive } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import ThemeSelector from './ThemeSelector.vue'
import QuestionCountSelector from './QuestionCountSelector.vue'
import DifficultySelector from './DifficultySelector.vue'
import type { QuizStartConfig } from '@/types/quiz'

defineProps<{
  isStarting: boolean
}>()

const emit = defineEmits<{
  start: [config: QuizStartConfig]
}>()

// 子Selectorのv-modelを同じreactiveオブジェクトへ集約する。
const form = reactive<QuizStartConfig>({
  theme: 'all',
  questionCount: 10,
  difficulty: 'all',
})
</script>

<template>
  <div class="app-card space-y-7 p-5 sm:p-6 md:p-8">
    <ThemeSelector v-model="form.theme" />

    <div class="grid gap-7 border-t border-app-border pt-7 md:grid-cols-2">
      <QuestionCountSelector v-model="form.questionCount" />
      <DifficultySelector v-model="form.difficulty" />
    </div>

    <div class="flex justify-end border-t border-app-border pt-6">
      <AppButton
        size="lg"
        class="w-full sm:w-auto sm:min-w-72"
        :loading="isStarting"
        loading-label="問題を準備しています..."
        @click="emit('start', { ...form })"
      >
        クイズを開始する
      </AppButton>
    </div>
  </div>
</template>
