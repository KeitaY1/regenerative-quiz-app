/*
 * 問題カタログと進行中のクイズセッションを管理するStore。
 * 問題取得・絞り込みはServiceへ委譲し、View間で現在問題・回答・進捗を共有する。
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  filterQuestions,
  loadAllQuestions,
  pickQuestions,
} from '@/services/quiz/questionService'
import { createQuizSummary } from '@/services/quiz/quizResultService'
import type { Question } from '@/types/question'
import type {
  QuizAnswer,
  QuizMode,
  QuizSession,
  QuizStartConfig,
  QuizSummary,
} from '@/types/quiz'
import { createId } from '@/utils/id'

const DEFAULT_CONFIG: QuizStartConfig = {
  theme: 'all',
  difficulty: 'all',
  questionCount: 10,
}

export const useQuizStore = defineStore('quiz', () => {
  // APIまたはIndexedDBから取得した現在公開中の問題カタログ。
  const allQuestions = ref<Question[]>([])

  // 開始条件、出題問題、回答、現在位置をまとめた画面横断の進行状態。
  const session = ref<QuizSession | null>(null)

  const isLoading = ref(false)

  const errorMessage = ref('')

  /** 問題が未読込の場合だけRepository経由でカタログを準備する。 */
  const ensureQuestionsLoaded = async (): Promise<void> => {
    if (allQuestions.value.length > 0) {
      return
    }

    isLoading.value = true
    errorMessage.value = ''

    try {
      allQuestions.value = await loadAllQuestions()
    } catch (error) {
      console.error('[quizStore] 問題データの読み込みに失敗しました。', error)

      errorMessage.value =
        error instanceof Error
          ? error.message
          : '問題データを読み込めませんでした。'

      throw error
    } finally {
      isLoading.value = false
    }
  }

  /** 選択条件で候補を絞り、指定件数をランダムに選んで通常クイズを開始する。 */
  const startQuiz = async (config: QuizStartConfig): Promise<boolean> => {
    errorMessage.value = ''

    try {
      await ensureQuestionsLoaded()
    } catch {
      return false
    }

    const candidates = filterQuestions(
      allQuestions.value,
      config.theme,
      config.difficulty,
    )

    // 指定件数を満たせない条件では、不完全なセッションを作らない。
    if (candidates.length < config.questionCount) {
      errorMessage.value = `条件に一致する問題が ${candidates.length} 問しかありません。条件を変更してください。`

      return false
    }

    session.value = {
      id: createId('session'),
      mode: 'normal',
      startedAt: new Date().toISOString(),
      config,
      questions: pickQuestions(candidates, config.questionCount),
      answers: [],
      currentIndex: 0,
      selectedAnswerIndex: null,
      isCompleted: false,
    }

    return true
  }

  /** 履歴・ブックマーク等が指定した問題IDだけで復習セッションを開始する。 */
  const startReviewQuiz = async (
    questionIds: number[],
    mode: QuizMode = 'review',
  ): Promise<boolean> => {
    errorMessage.value = ''

    try {
      await ensureQuestionsLoaded()
    } catch {
      return false
    }

    const questions = allQuestions.value.filter((question) =>
      questionIds.includes(question.id),
    )

    if (questions.length === 0) {
      errorMessage.value = '復習対象の問題がありません。'

      return false
    }

    session.value = {
      id: createId('session'),
      mode,
      startedAt: new Date().toISOString(),
      config: {
        ...DEFAULT_CONFIG,
        questionCount: questions.length,
      },
      questions,
      answers: [],
      currentIndex: 0,
      selectedAnswerIndex: null,
      isCompleted: false,
    }

    return true
  }

  // currentIndexを唯一の基準として、クイズ画面と解説画面へ同じ問題を公開する。
  const currentQuestion = computed(
    () => session.value?.questions[session.value.currentIndex] ?? null,
  )

  const currentAnswer = computed(() => {
    const question = currentQuestion.value

    if (!question || !session.value) {
      return null
    }

    return (
      session.value.answers.find(
        (answer) => answer.questionId === question.id,
      ) ?? null
    )
  })

  const totalQuestionCount = computed(
    () => session.value?.questions.length ?? 0,
  )

  const currentNumber = computed(() =>
    session.value ? session.value.currentIndex + 1 : 0,
  )

  const isLastQuestion = computed(() => {
    return session.value
      ? session.value.currentIndex === session.value.questions.length - 1
      : false
  })

  const answeredCount = computed(() => session.value?.answers.length ?? 0)

  const correctCount = computed(
    () =>
      session.value?.answers.filter((answer) => answer.isCorrect).length ?? 0,
  )

  const incorrectCount = computed(
    () => answeredCount.value - correctCount.value,
  )

  const selectedAnswerIndex = computed(
    () => session.value?.selectedAnswerIndex ?? null,
  )

  // 完了済みセッションだけを結果画面用Summaryへ変換する。
  const summary = computed<QuizSummary | null>(() => {
    if (!session.value || !session.value.isCompleted) {
      return null
    }

    return createQuizSummary(session.value)
  })

  const selectAnswer = (index: number): void => {
    if (!session.value) {
      return
    }

    session.value.selectedAnswerIndex = index
  }

  /** 選択中の問題を採点し、問題ID単位で回答を置き換える。 */
  const answerCurrentQuestion = (): QuizAnswer | null => {
    if (
      !session.value ||
      !currentQuestion.value ||
      session.value.selectedAnswerIndex === null
    ) {
      return null
    }

    const question = currentQuestion.value

    const answer: QuizAnswer = {
      questionId: question.id,
      selectedAnswerIndex: session.value.selectedAnswerIndex,
      answerIndex: question.answerIndex,
      isCorrect: session.value.selectedAnswerIndex === question.answerIndex,
      answeredAt: new Date().toISOString(),
    }

    // 同じ問題へ戻って再回答した場合も、回答は1件だけ保持する。
    session.value.answers = [
      ...session.value.answers.filter(
        (item) => item.questionId !== question.id,
      ),
      answer,
    ]

    return answer
  }

  const goToNextQuestion = (): void => {
    if (!session.value || isLastQuestion.value) {
      return
    }

    session.value.currentIndex += 1

    const nextQuestion = session.value.questions[session.value.currentIndex]

    // 次の問題に既存回答がある場合は、選択状態もその回答へ戻す。
    const previousAnswer = session.value.answers.find(
      (answer) => answer.questionId === nextQuestion.id,
    )

    session.value.selectedAnswerIndex =
      previousAnswer?.selectedAnswerIndex ?? null
  }

  const completeQuiz = (): void => {
    if (!session.value) {
      return
    }

    session.value.isCompleted = true

    session.value.completedAt = new Date().toISOString()
  }

  const resetQuiz = (): void => {
    session.value = null
    errorMessage.value = ''
  }

  return {
    allQuestions,
    session,
    isLoading,
    errorMessage,
    currentQuestion,
    currentAnswer,
    totalQuestionCount,
    currentNumber,
    isLastQuestion,
    answeredCount,
    correctCount,
    incorrectCount,
    selectedAnswerIndex,
    summary,
    ensureQuestionsLoaded,
    startQuiz,
    startReviewQuiz,
    selectAnswer,
    answerCurrentQuestion,
    goToNextQuestion,
    completeQuiz,
    resetQuiz,
  }
})
