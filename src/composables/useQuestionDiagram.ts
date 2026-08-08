/* categoryとJSON由来IDから、public配下の図解URLを決定的に生成する。 */
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { getCategoryLabel, QUESTION_CATEGORIES } from '@/constants/quiz'
import type { Question, QuestionCategory } from '@/types/question'
import type { QuestionDiagram } from '@/types/questionDiagram'

export type QuestionDiagramIdentity = Pick<Question, 'category' | 'sourceId'>

const isQuestionCategory = (category: unknown): category is QuestionCategory => {
  return QUESTION_CATEGORIES.some((candidate) => candidate === category)
}

export const buildQuestionDiagramPath = ({
  category,
  sourceId,
}: QuestionDiagramIdentity): string => {
  if (!isQuestionCategory(category)) {
    throw new Error(`図解用のcategoryが不正です: ${String(category)}`)
  }

  if (!Number.isSafeInteger(sourceId) || sourceId <= 0) {
    throw new Error(`図解用のsourceIdが不正です: ${String(sourceId)}`)
  }

  return `/images/question-explanations/${category}/${String(sourceId).padStart(3, '0')}.svg`
}

export const useQuestionDiagram = (identity: MaybeRefOrGetter<QuestionDiagramIdentity>) => {
  const questionDiagram = computed<QuestionDiagram>(() => {
    const { category, sourceId } = toValue(identity)

    return {
      imagePath: buildQuestionDiagramPath({ category, sourceId }),
      alt: `${getCategoryLabel(category)}・問題${sourceId}の解説図`,
    }
  })

  return {
    questionDiagram,
  }
}
