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
  <div class="rounded-2xl border border-app-border bg-app-surface p-8 text-center">
    <div
      class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-light text-2xl text-primary"
    >
      <slot name="icon">🌱</slot>
    </div>
    <p class="font-bold text-app-text">{{ title }}</p>
    <p v-if="description" class="mt-2 text-sm leading-6 text-app-muted">
      {{ description }}
    </p>

    <div v-if="$slots.default" class="mt-6 flex justify-center">
      <slot />
    </div>
  </div>
</template>
