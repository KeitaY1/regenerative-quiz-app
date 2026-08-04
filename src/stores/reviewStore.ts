/*
 * localStorageに保存する従来の復習習熟度状態を管理するStore。
 * 履歴ベースの復習一覧とは別系統で、回答結果を問題ごとのReviewItemへ反映する。
 */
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
  // 起動時に端末内の復習状態を復元し、更新のたびに同じキーへ保存する。
  const items = ref<ReviewItem[]>(loadReviewItems())

  const persist = (): void => saveReviewItems(items.value)

  /** 複数回答を順番に適用し、最後に一度だけlocalStorageへ永続化する。 */
  const applyAnswers = (answers: QuizAnswer[], questions: Question[]): void => {
    let next = [...items.value]
    // キーは問題ID。回答へカテゴリを補うため、同じセッションの問題一覧から対応を探す。
    answers.forEach((answer) => {
      const question = questions.find((item) => item.id === answer.questionId)
      if (!question) return
      next = updateReviewItemByAnswer(next, {
        questionId: answer.questionId,
        category: question.category,
        isCorrect: answer.isCorrect,
        answeredAt: answer.answeredAt,
      })
    })
    items.value = next
    persist()
  }

  // 手動追加は不正解として扱い、既存の習熟度更新規則へ合流させる。
  const addManually = (question: Question): void => {
    items.value = updateReviewItemByAnswer(items.value, {
      questionId: question.id,
      category: question.category,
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
