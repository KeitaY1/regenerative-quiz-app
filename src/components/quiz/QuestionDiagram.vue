<script setup lang="ts">
/*
 * 検証済みの図解メタデータをimgとして表示し、画像単体の失敗を親へ通知する。
 * embedded時は外側のアコーディオンへ見出しと余白の責務を委譲する。
 */
import { ref, watch } from 'vue'
import type { QuestionDiagram } from '@/types/questionDiagram'

const props = withDefaults(
  defineProps<{
    diagram: QuestionDiagram
    embedded?: boolean
  }>(),
  {
    embedded: false,
  },
)

const emit = defineEmits<{
  error: []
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
  emit('error')
}
</script>

<template>
  <section
    v-if="isImageVisible"
    :class="props.embedded ? '' : 'border-t border-app-border px-5 py-5 sm:px-6 sm:py-6'"
  >
    <h3 v-if="!props.embedded" class="app-section-title">図解</h3>

    <figure
      class="rounded-xl border border-app-border bg-slate-50 p-2 sm:p-4"
      :class="props.embedded ? '' : 'mt-4'"
    >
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
