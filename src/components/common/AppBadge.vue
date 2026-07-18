<script setup lang="ts">
type Tone = 'green' | 'orange' | 'red' | 'blue' | 'purple' | 'slate'

withDefaults(
  defineProps<{
    tone?: Tone
  }>(),
  {
    tone: 'slate',
  },
)
</script>

<template>
  <span
    class="inline-flex items-center rounded-lg border px-3 py-1 text-sm font-bold"
    :class="{
      'border-emerald-200 bg-emerald-50 text-emerald-700': tone === 'green',
      'border-orange-200 bg-orange-50 text-orange-700': tone === 'orange',
      'border-rose-200 bg-rose-50 text-rose-700': tone === 'red',
      'border-blue-200 bg-blue-50 text-blue-700': tone === 'blue',
      'border-violet-200 bg-violet-50 text-violet-700': tone === 'purple',
      'border-slate-200 bg-slate-50 text-slate-700': tone === 'slate',
    }"
  >
    <slot />
  </span>
</template>
