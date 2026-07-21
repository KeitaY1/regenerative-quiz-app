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

const safeMax = computed(() => {
  return Number.isFinite(props.max) && props.max > 0 ? props.max : 100
})

const safeValue = computed(() => {
  return Number.isFinite(props.value) ? clamp(props.value, 0, safeMax.value) : 0
})

const width = computed(() => `${(safeValue.value / safeMax.value) * 100}%`)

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
  <div
    class="h-2 w-full overflow-hidden rounded-full bg-slate-200"
    role="progressbar"
    aria-label="進捗"
    aria-valuemin="0"
    :aria-valuemax="safeMax"
    :aria-valuenow="safeValue"
  >
    <div class="h-full rounded-full transition-all" :class="toneClass" :style="{ width }" />
  </div>
</template>
