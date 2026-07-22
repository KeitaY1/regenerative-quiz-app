<script setup lang="ts">
import { computed } from 'vue'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const props = withDefaults(
  defineProps<{
    variant?: Variant
    size?: Size
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    fullWidth?: boolean
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    disabled: false,
    fullWidth: false,
  },
)

const variantClasses = computed(() => {
  if (props.disabled) {
    return 'cursor-not-allowed border-app-border bg-slate-100 text-app-muted shadow-none'
  }

  return {
    primary:
      'border-primary bg-primary text-white shadow-sm hover:border-primary-hover hover:bg-primary-hover active:bg-teal-900',
    secondary:
      'border-slate-300 bg-app-surface text-primary shadow-sm hover:border-slate-400 hover:bg-primary-light focus-visible:border-primary active:bg-teal-200',
    ghost:
      'border-transparent bg-transparent text-app-muted hover:bg-slate-100 hover:text-app-text active:bg-slate-200',
    danger:
      'border-error bg-error text-white shadow-sm hover:border-red-700 hover:bg-red-700 active:bg-red-800 focus-visible:ring-error',
  }[props.variant]
})

const sizeClasses = computed(() => {
  return {
    sm: 'min-h-9 px-4 text-sm',
    md: 'min-h-11 px-5 text-base',
    lg: 'min-h-14 px-7 text-lg',
  }[props.size]
})
</script>

<template>
  <button
    :type="props.type"
    :disabled="props.disabled"
    class="inline-flex items-center justify-center gap-2 rounded-xl border text-center font-bold leading-6 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:translate-y-px"
    :class="[variantClasses, sizeClasses, props.fullWidth ? 'w-full' : '']"
  >
    <slot />
  </button>
</template>
