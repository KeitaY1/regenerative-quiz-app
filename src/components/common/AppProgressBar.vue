<script setup lang="ts">
import { computed } from 'vue'
import { clamp } from '@/utils/number'

const props = withDefaults(
  defineProps<{
    value: number
    max?: number
    tone?: 'green' | 'blue' | 'orange' | 'red' | 'purple'
  }>(),
  {
    max: 100,
    tone: 'green',
  },
)

const width = computed(() => `${clamp((props.value / props.max) * 100, 0, 100)}%`)

const toneClass = computed(() => {
  if (props.tone === 'orange') {
    return 'bg-warning'
  }

  if (props.tone === 'red') {
    return 'bg-error'
  }

  return 'bg-primary'
})
</script>

<template>
  <div class="h-2 w-full overflow-hidden rounded-full bg-slate-200">
    <div class="h-full rounded-full transition-all" :class="toneClass" :style="{ width }" />
  </div>
</template>
