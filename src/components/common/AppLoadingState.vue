<script setup lang="ts">
withDefaults(
  defineProps<{
    message?: string
  }>(),
  {
    message: '読み込んでいます',
  },
)
</script>

<template>
  <div class="app-state-panel" role="status" aria-live="polite">
    <div class="app-spinner" aria-hidden="true" />
    <p class="mt-4 wrap-break-word font-bold text-app-muted">{{ message }}</p>
  </div>
</template>
