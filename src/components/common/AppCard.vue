<script setup lang="ts">
withDefaults(
  defineProps<{
    as?: string
    padded?: boolean
  }>(),
  {
    as: 'div',
    padded: true,
  },
)
</script>

<template>
  <component
    :is="as"
    class="rounded-2xl border border-slate-200 bg-white shadow-sm"
    :class="padded ? 'p-5 md:p-6' : ''"
  >
    <slot />
  </component>
</template>
