<script setup lang="ts">
import { ref, watch } from 'vue'
import type { QuestionDiagram } from '@/types/questionDiagram'

const props = defineProps<{
  diagram: QuestionDiagram
}>()

const isImageVisible = ref(false)

watch(
  () => [props.diagram.imagePath, props.diagram.alt] as const,
  ([imagePath, alt]) => {
    // 検証済みデータが前提でも、空altの画像を読み上げ対象として残さない。
    isImageVisible.value = Boolean(imagePath && alt.trim())
  },
  { immediate: true },
)

const handleImageError = (): void => {
  // 図解は補助教材なので、画像だけを取り除き、解説とクイズ操作は維持する。
  isImageVisible.value = false
}
</script>

<template>
  <section v-if="isImageVisible" class="border-t border-app-border px-5 py-5 sm:px-6 sm:py-6">
    <h3 class="app-section-title">図解</h3>

    <figure class="mt-4 rounded-xl border border-app-border bg-slate-50 p-2 sm:p-4">
      <img
        :key="props.diagram.imagePath"
        :src="props.diagram.imagePath"
        :alt="props.diagram.alt"
        class="mx-auto block h-auto w-full max-w-4xl"
        loading="lazy"
        decoding="async"
        @error="handleImageError"
      />
    </figure>
  </section>
</template>
