<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <header class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
    <div>
      <h1 class="text-3xl font-black tracking-tight text-slate-950 md:text-4xl">
        {{ title }}
      </h1>

      <p v-if="description" class="mt-2 text-sm font-medium text-slate-500 md:text-base">
        {{ description }}
      </p>
    </div>

    <div v-if="$slots.default" class="shrink-0">
      <slot />
    </div>
  </header>
</template>
