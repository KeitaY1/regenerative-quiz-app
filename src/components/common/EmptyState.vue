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
  <div class="rounded-2xl border border-slate-300 bg-app-surface p-8 text-center">
    <div
      class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-light text-2xl text-primary"
      aria-hidden="true"
    >
      <slot name="icon">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          class="size-6"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M12 21c4.5-2.6 7-6.2 7-10.2C19 6.5 15.9 3 12 3S5 6.5 5 10.8C5 14.8 7.5 18.4 12 21Z"
          />
          <path d="M8.5 12.5c2.8 0 5-2.2 5-5" />
          <path d="M10 16c0-3.2 2.4-5.8 5.5-6.3" />
        </svg>
      </slot>
    </div>
    <p class="wrap-break-word font-bold text-app-text">{{ title }}</p>
    <p v-if="description" class="mt-2 wrap-break-word text-sm leading-6 text-app-muted">
      {{ description }}
    </p>

    <div v-if="$slots.default" class="mt-6 flex justify-center">
      <slot />
    </div>
  </div>
</template>
