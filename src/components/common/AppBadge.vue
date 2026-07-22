<script setup lang="ts">
import { computed } from 'vue'

type Tone = 'green' | 'orange' | 'red' | 'blue' | 'purple' | 'slate'

const props = withDefaults(
  defineProps<{
    tone?: Tone
  }>(),
  {
    tone: 'slate',
  },
)

const toneClass = computed(() => {
  if (props.tone === 'green') {
    return 'border-teal-200 bg-primary-light text-primary'
  }

  if (props.tone === 'red') {
    return 'border-red-200 bg-error-light text-error'
  }

  return 'border-app-border bg-slate-50 text-slate-700'
})
</script>

<template>
  <span
    class="inline-flex max-w-full items-center rounded-lg border px-3 py-1 text-left text-sm leading-5 font-bold whitespace-normal wrap-break-word"
    :class="toneClass"
  >
    <slot />
  </span>
</template>
