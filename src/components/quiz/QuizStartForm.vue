<script setup lang="ts">
/* カテゴリと出題数を1つのQuizStartConfigへまとめ、開始画面へ通知するフォーム。 */
import { reactive, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import CategorySelector from './CategorySelector.vue'
import QuestionCountSelector from './QuestionCountSelector.vue'
import type { QuizStartConfig } from '@/types/quiz'
import type { QuestionCategory } from '@/types/question'

const props = withDefaults(
  defineProps<{
    isStarting: boolean
    isDisabled: boolean
    initialCategory?: QuestionCategory | 'all'
  }>(),
  {
    initialCategory: 'all',
  },
)

const emit = defineEmits<{
  start: [config: QuizStartConfig]
}>()

// 子Selectorのv-modelを同じreactiveオブジェクトへ集約する。
const form = reactive<QuizStartConfig>({
  category: props.initialCategory,
  questionCount: 10,
})

watch(
  () => props.initialCategory,
  (category) => {
    form.category = category
  },
)
</script>

<template>
  <div class="app-card space-y-7 p-5 sm:p-6 md:p-8">
    <CategorySelector v-model="form.category" />

    <div class="max-w-md border-t border-app-border pt-7">
      <QuestionCountSelector v-model="form.questionCount" />
    </div>

    <div class="flex justify-end border-t border-app-border pt-6">
      <AppButton
        size="lg"
        class="w-full sm:w-auto sm:min-w-72"
        :disabled="isDisabled"
        :loading="isStarting"
        loading-label="問題を準備しています..."
        @click="emit('start', { ...form })"
      >
        クイズを開始する
      </AppButton>
    </div>
  </div>
</template>
