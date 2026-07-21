<script setup lang="ts">
/* Questionの選択肢indexを表示・選択し、親へ同じindexを返す共通リスト。 */
import { CHOICE_LABELS } from '@/constants/quiz'

const props = defineProps<{
  choices: string[]
  selectedIndex: number | null
  readonly?: boolean
}>()

const emit = defineEmits<{
  select: [index: number]
}>()

const selectChoice = (index: number): void => {
  // 解説などの閲覧専用表示では選択状態を変更しない。
  if (props.readonly) {
    return
  }

  emit('select', index)
}
</script>

<template>
  <div class="space-y-3">
    <button
      v-for="(choice, index) in props.choices"
      :key="`${index}-${choice}`"
      type="button"
      :disabled="props.readonly"
      class="group flex min-h-14 w-full items-center gap-4 rounded-xl border px-4 py-3 text-left transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
      :class="
        props.selectedIndex === index
          ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-sm'
          : 'border-slate-200 bg-white text-slate-900 hover:border-emerald-300 hover:bg-emerald-50/40'
      "
      @click="selectChoice(index)"
    >
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-lg border text-base font-black transition"
        :class="
          props.selectedIndex === index
            ? 'border-emerald-700 bg-emerald-700 text-white'
            : 'border-slate-200 bg-slate-50 text-emerald-700 group-hover:border-emerald-200'
        "
      >
        {{ CHOICE_LABELS[index] }}
      </span>

      <span class="flex-1 text-sm font-bold leading-7 md:text-base">
        {{ choice }}
      </span>

      <span
        class="flex size-5 shrink-0 items-center justify-center rounded-full border transition"
        :class="
          props.selectedIndex === index
            ? 'border-emerald-700 bg-emerald-700 ring-4 ring-emerald-100'
            : 'border-slate-300 bg-white'
        "
        aria-hidden="true"
      >
        <span v-if="props.selectedIndex === index" class="size-2 rounded-full bg-white" />
      </span>
    </button>
  </div>
</template>
