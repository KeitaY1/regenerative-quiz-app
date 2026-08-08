<script setup lang="ts">
/* 表示順のラベルを付け、選択時はQuestion元配列のindexを親へ返す共通リスト。 */
import { CHOICE_LABELS } from '@/constants/quiz'
import type { DisplayChoice } from '@/types/quiz'

const props = defineProps<{
  choices: DisplayChoice[]
  selectedOriginalIndex: number | null
  readonly?: boolean
}>()

const emit = defineEmits<{
  select: [originalIndex: number]
}>()

const selectChoice = (choice: DisplayChoice): void => {
  // 解説などの閲覧専用表示では選択状態を変更しない。
  if (props.readonly) {
    return
  }

  emit('select', choice.originalIndex)
}
</script>

<template>
  <div class="space-y-3" role="group" aria-label="選択肢">
    <button
      v-for="(choice, displayIndex) in props.choices"
      :key="choice.originalIndex"
      type="button"
      :disabled="props.readonly"
      class="group flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:gap-4 sm:px-4"
      :class="
        props.selectedOriginalIndex === choice.originalIndex
          ? 'border-primary bg-primary-light text-app-text shadow-sm hover:border-primary'
          : props.readonly
            ? 'cursor-not-allowed border-app-border bg-app-surface text-app-text'
            : 'border-slate-300 bg-app-surface text-app-text hover:border-slate-400 hover:bg-primary-light/40'
      "
      :aria-pressed="props.selectedOriginalIndex === choice.originalIndex"
      @click="selectChoice(choice)"
    >
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-lg border text-base font-black transition"
        :class="
          props.selectedOriginalIndex === choice.originalIndex
            ? 'border-primary bg-primary text-white'
            : props.readonly
              ? 'border-app-border bg-slate-50 text-primary'
              : 'border-slate-300 bg-slate-50 text-primary group-hover:border-slate-400'
        "
      >
        {{ CHOICE_LABELS[displayIndex] }}
      </span>

      <span class="min-w-0 flex-1 text-sm font-bold leading-7 sm:text-base">
        {{ choice.text }}
      </span>

      <span
        class="flex size-5 shrink-0 items-center justify-center rounded-full border transition"
        :class="
          props.selectedOriginalIndex === choice.originalIndex
            ? 'border-primary bg-primary ring-4 ring-primary-light'
            : 'border-slate-300 bg-white'
        "
        aria-hidden="true"
      >
        <span
          v-if="props.selectedOriginalIndex === choice.originalIndex"
          class="size-2 rounded-full bg-white"
        />
      </span>
    </button>
  </div>
</template>
