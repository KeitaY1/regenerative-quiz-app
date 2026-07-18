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
</script>

<template>
  <div class="h-2 w-full overflow-hidden rounded-full bg-slate-200">
    <div
      class="h-full rounded-full transition-all"
      :class="{
        'bg-emerald-600': tone === 'green',
        'bg-blue-500': tone === 'blue',
        'bg-orange-500': tone === 'orange',
        'bg-rose-500': tone === 'red',
        'bg-violet-500': tone === 'purple',
      }"
      :style="{ width }"
    />
  </div>
</template>
