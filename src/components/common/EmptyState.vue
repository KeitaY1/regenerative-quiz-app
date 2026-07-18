<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    description?: string
  }>(),
  {
    description: '',
  },
)
</script>

<template>
  <div class="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
    <div
      class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-2xl shadow-sm"
    >
      <slot name="icon">🌱</slot>
    </div>
    <p class="font-bold text-slate-900">{{ title }}</p>
    <p v-if="description" class="mt-2 text-sm leading-6 text-slate-500">
      {{ description }}
    </p>
  </div>
</template>
