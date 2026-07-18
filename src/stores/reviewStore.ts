import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  getActiveReviewItems,
  getWeakReviewCount,
  loadReviewItems,
  saveReviewItems,
  updateReviewItemByAnswer,
} from '@/services/review/reviewService'
import type { ReviewItem } from '@/types/review'
import type { QuizAnswer } from '@/types/quiz'
import type { Question } from '@/types/question'

export const useReviewStore = defineStore('review', () => {
  const items = ref<ReviewItem[]>(loadReviewItems())

  const persist = (): void => saveReviewItems(items.value)

  const applyAnswers = (answers: QuizAnswer[], questions: Question[]): void => {
    let next = [...items.value]
    answers.forEach((answer) => {
      const question = questions.find((item) => item.id === answer.questionId)
      if (!question) return
      next = updateReviewItemByAnswer(next, {
        questionId: answer.questionId,
        theme: question.theme,
        isCorrect: answer.isCorrect,
        answeredAt: answer.answeredAt,
      })
    })
    items.value = next
    persist()
  }

  const addManually = (question: Question): void => {
    items.value = updateReviewItemByAnswer(items.value, {
      questionId: question.id,
      theme: question.theme,
      isCorrect: false,
      answeredAt: new Date().toISOString(),
    })
    persist()
  }

  const activeReviewItems = computed(() => getActiveReviewItems(items.value))
  const reviewTargetCount = computed(() => activeReviewItems.value.length)
  const weakCount = computed(() => getWeakReviewCount(items.value))

  const getItemByQuestionId = (questionId: number): ReviewItem | undefined => {
    return items.value.find((item) => item.questionId === questionId)
  }

  return {
    items,
    activeReviewItems,
    reviewTargetCount,
    weakCount,
    applyAnswers,
    addManually,
    getItemByQuestionId,
  }
})
