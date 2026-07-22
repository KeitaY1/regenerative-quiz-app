<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <header class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
    <div class="min-w-0">
      <h1 class="wrap-break-word text-3xl font-black tracking-tight text-app-text md:text-4xl">
        {{ title }}
      </h1>

      <p
        v-if="description"
        class="mt-2 wrap-break-word text-sm font-medium leading-7 text-app-muted md:text-base"
      >
        {{ description }}
      </p>
    </div>

    <div v-if="$slots.default" class="shrink-0">
      <slot />
    </div>
  </header>
</template>
