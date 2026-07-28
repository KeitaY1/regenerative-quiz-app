<script setup lang="ts">
/*
 * Teleport先でも背景へフォーカスを逃がさず、開閉前後のフォーカスとスクロールを復元する。
 * dismissible=falseは、利用者が選択するまで閉じられない確認フローで使用する。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    titleId: string
    size?: 'md' | 'lg' | 'xl'
    dismissible?: boolean
  }>(),
  {
    size: 'lg',
    dismissible: true,
  },
)

const emit = defineEmits<{
  close: []
}>()

const dialogRef = ref<HTMLElement | null>(null)
const closeButtonRef = ref<HTMLButtonElement | null>(null)

let previouslyFocusedElement: HTMLElement | null = null
let previousBodyOverflow = ''

const sizeClass = computed(() => {
  return {
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  }[props.size]
})

const getFocusableElements = (): HTMLElement[] => {
  if (!dialogRef.value) {
    return []
  }

  return Array.from(
    dialogRef.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  )
}

const handleKeydown = (event: KeyboardEvent): void => {
  // 閉じられない確認モーダルでもEscapeの既定動作は抑止し、意図しない回避を防ぐ。
  if (event.key === 'Escape') {
    event.preventDefault()

    if (props.dismissible) {
      emit('close')
    }

    return
  }

  if (event.key !== 'Tab') {
    return
  }

  const focusableElements = getFocusableElements()

  if (focusableElements.length === 0) {
    event.preventDefault()
    dialogRef.value?.focus()
    return
  }

  const firstElement = focusableElements[0]
  const lastElement = focusableElements[focusableElements.length - 1]

  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault()
    lastElement.focus()
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault()
    firstElement.focus()
  }
}

const activateModal = async (): Promise<void> => {
  // 閉じた後に操作位置を失わないよう、表示前のフォーカスと背景スクロール設定を保存する。
  previouslyFocusedElement =
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  previousBodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', handleKeydown)

  await nextTick()

  // 閉じるボタンがない場合は最初の操作へ移し、確認フローをキーボードだけでも開始できるようにする。
  const initialFocusTarget = closeButtonRef.value ?? getFocusableElements()[0] ?? dialogRef.value

  initialFocusTarget?.focus()
}

const deactivateModal = (): void => {
  window.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = previousBodyOverflow
  previouslyFocusedElement?.focus()
  previouslyFocusedElement = null
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void activateModal()
      return
    }

    deactivateModal()
  },
  {
    immediate: true,
  },
)

onBeforeUnmount(() => {
  deactivateModal()
})

const handleBackdropClick = (): void => {
  if (props.dismissible) {
    emit('close')
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="props.open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
      role="presentation"
      @click.self="handleBackdropClick"
    >
      <section
        ref="dialogRef"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="props.titleId"
        tabindex="-1"
        class="flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden rounded-2xl border border-slate-300 bg-app-surface shadow-xl"
        :class="sizeClass"
      >
        <header
          class="flex shrink-0 items-start justify-between gap-4 border-b border-app-border px-5 py-4 sm:px-6 sm:py-5"
        >
          <div class="min-w-0 flex-1 wrap-break-word">
            <slot name="header" />
          </div>

          <button
            v-if="props.dismissible"
            ref="closeButtonRef"
            type="button"
            class="flex size-11 shrink-0 items-center justify-center rounded-xl text-2xl text-app-muted transition hover:bg-slate-100 hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="閉じる"
            @click="emit('close')"
          >
            ×
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <slot />
        </div>

        <footer v-if="$slots.footer" class="shrink-0 border-t border-app-border px-5 py-4 sm:px-6">
          <slot name="footer" />
        </footer>
      </section>
    </div>
  </Teleport>
</template>
