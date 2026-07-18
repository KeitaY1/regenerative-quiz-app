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
    return 'border-slate-200 bg-slate-200 text-white cursor-not-allowed shadow-none'
  }

  return {
    primary: 'border-emerald-700 bg-emerald-700 text-white shadow-sm hover:bg-emerald-800',
    secondary: 'border-slate-200 bg-white text-slate-800 shadow-sm hover:bg-slate-50',
    ghost: 'border-transparent bg-transparent text-slate-700 hover:bg-slate-100',
    danger: 'border-rose-600 bg-rose-600 text-white shadow-sm hover:bg-rose-700',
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
    class="inline-flex items-center justify-center gap-2 rounded-xl border font-bold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
    :class="[variantClasses, sizeClasses, props.fullWidth ? 'w-full' : '']"
  >
    <slot />
  </button>
</template>
