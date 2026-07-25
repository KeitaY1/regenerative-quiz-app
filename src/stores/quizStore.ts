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
import { inProgressQuizRepository } from '@/services/quiz/inProgressQuizRepository'
import { createQuizSummary } from '@/services/quiz/quizResultService'
import { useAuthStore } from '@/stores/authStore'
import {
  IN_PROGRESS_QUIZ_VERSION,
  type InProgressQuizSnapshot,
  type QuizSessionScreen,
} from '@/types/inProgressQuiz'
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
  const authStore = useAuthStore()

  // APIまたはIndexedDBから取得した現在公開中の問題カタログ。
  const allQuestions = ref<Question[]>([])

  // 開始条件、出題問題、回答、現在位置をまとめた画面横断の進行状態。
  const session = ref<QuizSession | null>(null)

  const isLoading = ref(false)

  const errorMessage = ref('')

  const currentScreen = ref<QuizSessionScreen>('question')

  const recoverableQuiz = ref<InProgressQuizSnapshot | null>(null)

  const isRecoveryPromptVisible = ref(false)

  const isSessionHistorySaved = ref(false)

  const createInProgressSnapshot = (): InProgressQuizSnapshot | null => {
    const currentSession = session.value
    const userId = authStore.user?.id

    if (!currentSession || currentSession.isCompleted || !userId) {
      return null
    }

    return {
      version: IN_PROGRESS_QUIZ_VERSION,
      userId,
      savedAt: new Date().toISOString(),
      screen: currentScreen.value,
      session: {
        id: currentSession.id,
        mode: currentSession.mode,
        startedAt: currentSession.startedAt,
        config: { ...currentSession.config },
        questions: currentSession.questions.map((question) => ({
          ...question,
          choices: [...question.choices],
          ...(question.wrongChoiceExplanation
            ? {
                wrongChoiceExplanation: {
                  ...question.wrongChoiceExplanation,
                },
              }
            : {}),
        })),
        answers: currentSession.answers.map((answer) => ({ ...answer })),
        currentIndex: currentSession.currentIndex,
        selectedAnswerIndex: currentSession.selectedAnswerIndex,
      },
    }
  }

  const persistInProgressQuiz = (): boolean => {
    const snapshot = createInProgressSnapshot()

    if (!snapshot) {
      return false
    }

    const isSaved = inProgressQuizRepository.save(snapshot)

    if (isSaved) {
      recoverableQuiz.value = snapshot
    }

    return isSaved
  }

  const beginSession = (nextSession: QuizSession): void => {
    session.value = nextSession
    currentScreen.value = 'question'
    isRecoveryPromptVisible.value = false
    isSessionHistorySaved.value = false
    persistInProgressQuiz()
  }

  const shouldRequestRecoveryBeforeStarting = (): boolean => {
    if (session.value && !session.value.isCompleted) {
      persistInProgressQuiz()
    }

    if (!recoverableQuiz.value) {
      return false
    }

    errorMessage.value = ''
    isRecoveryPromptVisible.value = true
    return true
  }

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

  const startQuizWithoutRecoveryCheck = async (config: QuizStartConfig): Promise<boolean> => {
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

    beginSession({
      id: createId('session'),
      mode: 'normal',
      startedAt: new Date().toISOString(),
      config,
      questions: pickQuestions(candidates, config.questionCount),
      answers: [],
      currentIndex: 0,
      selectedAnswerIndex: null,
      isCompleted: false,
    })

    return true
  }

  const startReviewQuizWithoutRecoveryCheck = async (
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

    beginSession({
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
    })

    return true
  }

  /** 選択条件で候補を絞り、指定件数をランダムに選んで通常クイズを開始する。 */
  const startQuiz = async (config: QuizStartConfig): Promise<boolean> => {
    if (shouldRequestRecoveryBeforeStarting()) {
      return false
    }

    return startQuizWithoutRecoveryCheck(config)
  }

  /** 履歴・ブックマーク等が指定した問題IDだけで復習セッションを開始する。 */
  const startReviewQuiz = async (
    questionIds: number[],
    mode: QuizMode = 'review',
  ): Promise<boolean> => {
    if (shouldRequestRecoveryBeforeStarting()) {
      return false
    }

    return startReviewQuizWithoutRecoveryCheck(questionIds, mode)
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

  const hasRecoverableQuiz = computed(() => recoverableQuiz.value !== null)

  // 完了済みセッションだけを結果画面用Summaryへ変換する。
  const summary = computed<QuizSummary | null>(() => {
    if (!session.value || !session.value.isCompleted) {
      return null
    }

    return createQuizSummary(session.value)
  })

  const selectAnswer = (index: number): void => {
    if (
      !session.value ||
      !currentQuestion.value ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= currentQuestion.value.choices.length
    ) {
      return
    }

    session.value.selectedAnswerIndex = index
    persistInProgressQuiz()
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

    currentScreen.value = 'explanation'
    persistInProgressQuiz()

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

    currentScreen.value = 'question'
    persistInProgressQuiz()
  }

  const completeQuiz = (): void => {
    if (!session.value) {
      return
    }

    session.value.isCompleted = true

    session.value.completedAt = new Date().toISOString()

    recoverableQuiz.value = null
    isRecoveryPromptVisible.value = false
    isSessionHistorySaved.value = false
    inProgressQuizRepository.remove()
  }

  const resetQuiz = (): void => {
    session.value = null
    currentScreen.value = 'question'
    recoverableQuiz.value = null
    isRecoveryPromptVisible.value = false
    isSessionHistorySaved.value = false
    errorMessage.value = ''
    inProgressQuizRepository.remove()
  }

  const prepareInProgressQuiz = (userId: string | null): void => {
    if (!userId || session.value?.isCompleted) {
      recoverableQuiz.value = null
      isRecoveryPromptVisible.value = false
      return
    }

    const snapshot = inProgressQuizRepository.loadForUser(userId)

    recoverableQuiz.value = snapshot
    isRecoveryPromptVisible.value = snapshot !== null
  }

  const restoreInProgressQuiz = (): QuizSessionScreen | null => {
    const userId = authStore.user?.id

    if (!userId) {
      errorMessage.value = 'ログイン状態を確認できないため、クイズを再開できません。'
      return null
    }

    const snapshot = inProgressQuizRepository.loadForUser(userId)

    if (!snapshot) {
      recoverableQuiz.value = null
      isRecoveryPromptVisible.value = false
      errorMessage.value = '保存されていたクイズを復元できませんでした。'
      return null
    }

    session.value = {
      ...snapshot.session,
      config: { ...snapshot.session.config },
      questions: snapshot.session.questions.map((question) => ({
        ...question,
        choices: [...question.choices],
        ...(question.wrongChoiceExplanation
          ? {
              wrongChoiceExplanation: {
                ...question.wrongChoiceExplanation,
              },
            }
          : {}),
      })),
      answers: snapshot.session.answers.map((answer) => ({ ...answer })),
      isCompleted: false,
    }
    currentScreen.value = snapshot.screen
    recoverableQuiz.value = snapshot
    isRecoveryPromptVisible.value = false
    isSessionHistorySaved.value = false
    errorMessage.value = ''
    persistInProgressQuiz()

    return snapshot.screen
  }

  const restartInProgressQuiz = async (): Promise<boolean> => {
    const userId = authStore.user?.id

    if (!userId) {
      errorMessage.value = 'ログイン状態を確認できないため、クイズを開始できません。'
      return false
    }

    const snapshot = inProgressQuizRepository.loadForUser(userId)

    if (!snapshot) {
      recoverableQuiz.value = null
      isRecoveryPromptVisible.value = false
      errorMessage.value = '保存されていたクイズを確認できませんでした。'
      return false
    }

    const started =
      snapshot.session.mode === 'normal'
        ? await startQuizWithoutRecoveryCheck(snapshot.session.config)
        : await startReviewQuizWithoutRecoveryCheck(
            snapshot.session.questions.map((question) => question.id),
            snapshot.session.mode,
          )

    if (!started) {
      recoverableQuiz.value = snapshot
      isRecoveryPromptVisible.value = true
    }

    return started
  }

  const dismissRecoveryPrompt = (): void => {
    isRecoveryPromptVisible.value = false
    errorMessage.value = ''
  }

  const showRecoveryPrompt = (): void => {
    if (recoverableQuiz.value) {
      isRecoveryPromptVisible.value = true
    }
  }

  const markSessionHistorySaved = (): void => {
    if (session.value?.isCompleted) {
      isSessionHistorySaved.value = true
    }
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
    currentScreen,
    recoverableQuiz,
    isRecoveryPromptVisible,
    isSessionHistorySaved,
    hasRecoverableQuiz,
    summary,
    ensureQuestionsLoaded,
    startQuiz,
    startReviewQuiz,
    selectAnswer,
    answerCurrentQuestion,
    goToNextQuestion,
    completeQuiz,
    resetQuiz,
    prepareInProgressQuiz,
    restoreInProgressQuiz,
    restartInProgressQuiz,
    dismissRecoveryPrompt,
    showRecoveryPrompt,
    markSessionHistorySaved,
  }
})
