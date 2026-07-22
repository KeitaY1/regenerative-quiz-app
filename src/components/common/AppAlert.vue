<script setup lang="ts">
type AlertTone = 'error' | 'warning' | 'success' | 'info'

withDefaults(
  defineProps<{
    tone?: AlertTone
  }>(),
  {
    tone: 'error',
  },
)
</script>

<template>
  <div
    :role="tone === 'error' ? 'alert' : 'status'"
    class="flex items-start gap-3 rounded-xl border px-4 py-3 text-sm font-bold leading-6"
    :class="{
      'border-red-200 bg-error-light text-error': tone === 'error',
      'border-amber-200 bg-amber-50 text-warning': tone === 'warning',
      'border-green-200 bg-success-light text-success': tone === 'success',
      'border-teal-200 bg-primary-light text-primary': tone === 'info',
    }"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      class="mt-0.5 size-5 shrink-0"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path v-if="tone === 'success'" d="m8 12 2.5 2.5L16 9" />
      <template v-else>
        <path d="M12 8v5" />
        <path d="M12 16h.01" />
      </template>
    </svg>

    <div class="min-w-0 flex-1 wrap-break-word">
      <slot />
    </div>
  </div>
</template>
