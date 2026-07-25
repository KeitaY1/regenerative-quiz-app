import { computed, onBeforeUnmount, onMounted, ref, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { questionDiagramRepository } from '@/services/quiz/questionDiagramRepository'
import type { QuestionDiagramMap } from '@/types/questionDiagram'

export const useQuestionDiagram = (questionId: MaybeRefOrGetter<number>) => {
  const questionDiagrams = ref<QuestionDiagramMap>({})
  let isActive = true

  onMounted(async () => {
    const loadedQuestionDiagrams = await questionDiagramRepository.loadAll()

    // 画面遷移後に解決した取得処理で、破棄済みコンポーネントの状態を更新しない。
    if (isActive) {
      questionDiagrams.value = loadedQuestionDiagrams
    }
  })

  onBeforeUnmount(() => {
    isActive = false
  })

  const questionDiagram = computed(() => {
    return questionDiagrams.value[String(toValue(questionId))]
  })

  return {
    questionDiagram,
  }
}
