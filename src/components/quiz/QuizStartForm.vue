<script setup lang="ts">
/* テーマ・出題数・難易度を1つのQuizStartConfigへまとめ、開始画面へ通知するフォーム。 */
import { reactive } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import ThemeSelector from './ThemeSelector.vue'
import QuestionCountSelector from './QuestionCountSelector.vue'
import DifficultySelector from './DifficultySelector.vue'
import type { QuizStartConfig } from '@/types/quiz'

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
  <div class="space-y-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <ThemeSelector v-model="form.theme" />
    <QuestionCountSelector v-model="form.questionCount" />
    <DifficultySelector v-model="form.difficulty" />

    <div class="flex justify-center border-t border-slate-100 pt-6">
      <AppButton size="lg" class="w-full md:max-w-xl" @click="emit('start', { ...form })">
        クイズを開始する
      </AppButton>
    </div>
  </div>
</template>
