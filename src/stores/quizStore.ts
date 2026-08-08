/*
 * 問題カタログと進行中のクイズセッションを管理するStore。
 * 問題取得はService、タブ内保存はRepositoryへ委譲し、View間で現在問題・回答・進捗を共有する。
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { filterQuestions, loadAllQuestions, pickQuestions } from '@/services/quiz/questionService'
import { createDisplayChoices } from '@/services/quiz/choiceOrderService'
import { inProgressQuizRepository } from '@/services/quiz/inProgressQuizRepository'
import { createQuizSummary } from '@/services/quiz/quizResultService'
import { useAuthStore } from '@/stores/authStore'
import {
  IN_PROGRESS_QUIZ_VERSION,
  type InProgressQuizSnapshot,
  type QuizSessionScreen,
} from '@/types/inProgressQuiz'
import type { Question } from '@/types/question'
import {
  CHOICE_ORDER_VERSION,
  type DisplayChoice,
  type QuizAnswer,
  type QuizMode,
  type QuizSession,
  type QuizSessionOwner,
  type QuizStartConfig,
  type QuizSummary,
} from '@/types/quiz'
import { createId } from '@/utils/id'
import { measureSync } from '@/utils/performance'

const DEFAULT_CONFIG: QuizStartConfig = {
  category: 'all',
  questionCount: 10,
}

export const useQuizStore = defineStore('quiz', () => {
  const authStore = useAuthStore()

  // APIまたはIndexedDBから取得した現在公開中の問題カタログ。
  const allQuestions = ref<Question[]>([])

  // 成功した0件と未取得を分け、空カタログで通信を繰り返さない。
  const areQuestionsLoaded = ref(false)

  // 開始条件、出題問題、回答、現在位置をまとめた画面横断の進行状態。
  const session = ref<QuizSession | null>(null)

  const isLoading = ref(false)

  const errorMessage = ref('')

  const currentScreen = ref<QuizSessionScreen>('question')

  const recoverableQuiz = ref<InProgressQuizSnapshot | null>(null)

  const isRecoveryPromptVisible = ref(false)

  const isSessionHistorySaved = ref(false)

  let questionLoadRequest: {
    isAuthenticated: boolean
    promise: Promise<void>
  } | null = null

  let startOperationPromise: Promise<boolean> | null = null

  const getCurrentSessionOwner = (): QuizSessionOwner => {
    const userId = authStore.user?.id

    return userId
      ? {
          type: 'authenticated',
          userId,
        }
      : {
          type: 'guest',
        }
  }

  const isSessionOwnerCurrent = (owner: QuizSessionOwner): boolean => {
    return owner.type === 'guest' || owner.userId === authStore.user?.id
  }

  const canPersistSession = computed(() => {
    const owner = session.value?.owner

    return owner?.type === 'authenticated' && owner.userId === authStore.user?.id
  })

  // Store内部を丸ごと保存せず、同じ問題順とrevisionを再現する値だけを保存用型へ複製する。
  const createInProgressSnapshot = (): InProgressQuizSnapshot | null => {
    const currentSession = session.value

    if (
      !currentSession ||
      currentSession.isCompleted ||
      currentSession.owner.type !== 'authenticated' ||
      currentSession.owner.userId !== authStore.user?.id
    ) {
      return null
    }

    return {
      version: IN_PROGRESS_QUIZ_VERSION,
      userId: currentSession.owner.userId,
      savedAt: new Date().toISOString(),
      screen: currentScreen.value,
      session: {
        id: currentSession.id,
        mode: currentSession.mode,
        ...(currentSession.choiceOrderVersion === undefined
          ? {}
          : { choiceOrderVersion: currentSession.choiceOrderVersion }),
        startedAt: currentSession.startedAt,
        config: { ...currentSession.config },
        questions: currentSession.questions.map((question) => ({
          ...question,
          choices: [...question.choices],
          keyTerms: question.keyTerms.map((keyTerm) => ({ ...keyTerm })),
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
    // 前セッションの画面・確認・履歴保存状態を、新しい出題へ持ち越さない。
    session.value = nextSession
    currentScreen.value = 'question'
    isRecoveryPromptVisible.value = false
    isSessionHistorySaved.value = false

    if (nextSession.owner.type === 'guest') {
      // ゲスト開始時に以前の認証ユーザーの保存内容が残っていても、
      // 後からログインしたアカウントの復元候補として扱わない。
      recoverableQuiz.value = null
      inProgressQuizRepository.remove()
    }

    persistInProgressQuiz()
  }

  const shouldRequestRecoveryBeforeStarting = (): boolean => {
    if (session.value && !session.value.isCompleted) {
      persistInProgressQuiz()
    }

    // 新しい開始操作で既存スナップショットを上書きする前に、利用者へ選択を委ねる。
    if (!recoverableQuiz.value) {
      return false
    }

    errorMessage.value = ''
    isRecoveryPromptVisible.value = true
    return true
  }

  const loadQuestions = (isAuthenticated: boolean): Promise<void> => {
    if (areQuestionsLoaded.value) {
      return Promise.resolve()
    }

    if (questionLoadRequest?.isAuthenticated === isAuthenticated) {
      // 複数画面や事前取得と開始操作が重なっても、同じAPI・IndexedDB処理を1回に集約する。
      return questionLoadRequest.promise
    }

    isLoading.value = true

    const request = {
      isAuthenticated,
      promise: loadAllQuestions(isAuthenticated).then((questions) => {
        allQuestions.value = questions
        areQuestionsLoaded.value = true
      }),
    }

    questionLoadRequest = request

    void request.promise
      .finally(() => {
        if (questionLoadRequest === request) {
          questionLoadRequest = null
          isLoading.value = false
        }
      })
      .catch(() => {
        // 呼び出し元のawaitへ失敗を返し、finallyから未処理Promiseだけを発生させない。
      })

    return request.promise
  }

  /** 問題が未読込の場合だけRepository経由でカタログを準備する。 */
  const ensureQuestionsLoaded = async (
    isAuthenticated = authStore.isAuthenticated,
  ): Promise<void> => {
    errorMessage.value = ''

    try {
      await loadQuestions(isAuthenticated)
    } catch (error) {
      console.error('[quizStore] 問題データの読み込みに失敗しました。', error)

      errorMessage.value =
        error instanceof Error ? error.message : '問題データを読み込めませんでした。'

      throw error
    }
  }

  /** 選択中に準備を進め、失敗時は開始ボタンから同じ経路を再試行できる状態を維持する。 */
  const prefetchQuestions = async (): Promise<void> => {
    try {
      await loadQuestions(authStore.isAuthenticated)
    } catch {
      // 事前取得だけの失敗では画面をエラーにせず、明示的な開始操作時に再試行する。
    }
  }

  const startQuizWithoutRecoveryCheck = async (config: QuizStartConfig): Promise<boolean> => {
    // 問題取得中にログインしても、ゲストとして行った開始操作の所有状態は変更しない。
    const owner = getCurrentSessionOwner()

    errorMessage.value = ''

    try {
      await ensureQuestionsLoaded(owner.type === 'authenticated')
    } catch {
      return false
    }

    if (!isSessionOwnerCurrent(owner)) {
      errorMessage.value = '認証状態が変わったため、クイズを開始できませんでした。'
      return false
    }

    const selection = measureSync('question-selection', () => {
      const candidates = filterQuestions(allQuestions.value, config.category)

      return {
        candidateCount: candidates.length,
        questions:
          candidates.length >= config.questionCount
            ? pickQuestions(candidates, config.questionCount)
            : [],
      }
    })

    // 指定件数を満たせない条件では、不完全なセッションを作らない。
    if (selection.candidateCount < config.questionCount) {
      errorMessage.value =
        selection.candidateCount === 0
          ? '現在、このカテゴリの問題を準備中です。'
          : `条件に一致する問題が ${selection.candidateCount} 問しかありません。出題数を変更してください。`

      return false
    }

    beginSession({
      id: createId('session'),
      owner,
      mode: 'normal',
      choiceOrderVersion: CHOICE_ORDER_VERSION,
      startedAt: new Date().toISOString(),
      config,
      questions: selection.questions,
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
    const owner = getCurrentSessionOwner()

    errorMessage.value = ''

    try {
      await ensureQuestionsLoaded(owner.type === 'authenticated')
    } catch {
      return false
    }

    if (!isSessionOwnerCurrent(owner)) {
      errorMessage.value = '認証状態が変わったため、クイズを開始できませんでした。'
      return false
    }

    const questions = measureSync('question-selection', () => {
      const requestedQuestionIds = new Set(questionIds)

      return allQuestions.value.filter((question) => requestedQuestionIds.has(question.id))
    })

    if (questions.length === 0) {
      errorMessage.value = '復習対象の問題がありません。'

      return false
    }

    beginSession({
      id: createId('session'),
      owner,
      mode,
      choiceOrderVersion: CHOICE_ORDER_VERSION,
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

  const runStartOperation = async (operation: () => Promise<boolean>): Promise<boolean> => {
    if (startOperationPromise) {
      // クリック・Enter・別コンポーネントの開始要求が重なっても、セッションを二重生成しない。
      return startOperationPromise
    }

    const request = operation()

    startOperationPromise = request

    try {
      return await request
    } finally {
      if (startOperationPromise === request) {
        startOperationPromise = null
      }
    }
  }

  /** 選択条件で候補を絞り、指定件数をランダムに選んで通常クイズを開始する。 */
  const startQuiz = async (config: QuizStartConfig): Promise<boolean> => {
    return runStartOperation(async () => {
      if (shouldRequestRecoveryBeforeStarting()) {
        return false
      }

      return startQuizWithoutRecoveryCheck(config)
    })
  }

  /** 履歴・ブックマーク等が指定した問題IDだけで復習セッションを開始する。 */
  const startReviewQuiz = async (
    questionIds: number[],
    mode: QuizMode = 'review',
  ): Promise<boolean> => {
    return runStartOperation(async () => {
      if (shouldRequestRecoveryBeforeStarting()) {
        return false
      }

      return startReviewQuizWithoutRecoveryCheck(questionIds, mode)
    })
  }

  // currentIndexを唯一の基準として、クイズ画面と解説画面へ同じ問題を公開する。
  const currentQuestion = computed(
    () => session.value?.questions[session.value.currentIndex] ?? null,
  )

  const currentDisplayChoices = computed<DisplayChoice[]>(() => {
    const currentSession = session.value
    const question = currentQuestion.value

    if (!currentSession || !question) {
      return []
    }

    return createDisplayChoices({
      attemptId: currentSession.id,
      // DB内部Question.idとrevisionを使い、カテゴリ内sourceIdとは混同しない。
      questionIdentity: `${question.id}:${question.revisionId}`,
      choices: question.choices,
      choiceOrderVersion: currentSession.choiceOrderVersion,
    })
  })

  const currentAnswer = computed(() => {
    const question = currentQuestion.value

    if (!question || !session.value) {
      return null
    }

    return session.value.answers.find((answer) => answer.questionId === question.id) ?? null
  })

  const totalQuestionCount = computed(() => session.value?.questions.length ?? 0)

  const currentNumber = computed(() => (session.value ? session.value.currentIndex + 1 : 0))

  const isLastQuestion = computed(() => {
    return session.value ? session.value.currentIndex === session.value.questions.length - 1 : false
  })

  const answeredCount = computed(() => session.value?.answers.length ?? 0)

  const correctCount = computed(
    () => session.value?.answers.filter((answer) => answer.isCorrect).length ?? 0,
  )

  const incorrectCount = computed(() => answeredCount.value - correctCount.value)

  const selectedAnswerIndex = computed(() => session.value?.selectedAnswerIndex ?? null)

  const hasRecoverableQuiz = computed(() => recoverableQuiz.value !== null)

  // 完了済みセッションだけを結果画面用Summaryへ変換する。
  const summary = computed<QuizSummary | null>(() => {
    if (!session.value || !session.value.isCompleted) {
      return null
    }

    return createQuizSummary(session.value)
  })

  const selectAnswer = (originalIndex: number): void => {
    // 復元データやイベント引数が不正でも、現在問題の選択状態を壊さない。
    if (
      !session.value ||
      !currentQuestion.value ||
      !Number.isInteger(originalIndex) ||
      originalIndex < 0 ||
      originalIndex >= currentQuestion.value.choices.length
    ) {
      return
    }

    // 表示位置ではなく元choicesのindexを保存し、既存API・履歴形式との互換性を保つ。
    session.value.selectedAnswerIndex = originalIndex
    persistInProgressQuiz()
  }

  /**
   * 選択中の問題を採点し、解説画面の復元に必要な結果をStoreへ確定する。
   * 認証済み開始セッションだけはsessionStorageにも保存し、復元時に回答処理を再実行しない。
   */
  const answerCurrentQuestion = (): QuizAnswer | null => {
    if (!session.value || !currentQuestion.value || session.value.selectedAnswerIndex === null) {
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
      ...session.value.answers.filter((item) => item.questionId !== question.id),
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

    session.value.selectedAnswerIndex = previousAnswer?.selectedAnswerIndex ?? null

    currentScreen.value = 'question'
    persistInProgressQuiz()
  }

  const completeQuiz = (): void => {
    if (!session.value) {
      return
    }

    session.value.isCompleted = true

    session.value.completedAt = new Date().toISOString()

    // 完了後の履歴保存と途中再開を混同しないよう、進行中データは結果画面へ残さない。
    recoverableQuiz.value = null
    isRecoveryPromptVisible.value = false
    isSessionHistorySaved.value = false
    inProgressQuizRepository.remove()
  }

  const resetQuiz = (): void => {
    // 明示的な終了・ログアウトではメモリとsessionStorageを同時に破棄する。
    session.value = null
    currentScreen.value = 'question'
    recoverableQuiz.value = null
    isRecoveryPromptVisible.value = false
    isSessionHistorySaved.value = false
    errorMessage.value = ''
    inProgressQuizRepository.remove()
  }

  const prepareInProgressQuiz = (userId: string | null): void => {
    // Repositoryのユーザー照合と検証を通過した候補だけを、モーダル表示可能な状態へ置く。
    if (!userId) {
      recoverableQuiz.value = null
      isRecoveryPromptVisible.value = false
      inProgressQuizRepository.remove()
      return
    }

    // ゲストとして開始したセッションを、途中のログイン後に
    // アカウントの途中保存・復元対象へ切り替えない。
    if (session.value) {
      recoverableQuiz.value = null
      isRecoveryPromptVisible.value = false
      return
    }

    const snapshot = inProgressQuizRepository.loadForUser(userId)

    recoverableQuiz.value = snapshot
    isRecoveryPromptVisible.value = snapshot !== null
  }

  /**
   * 保存済みの問題順・回答・表示段階をStoreへ戻し、遷移先だけを呼び出し元へ返す。
   * 解説状態も採点済み回答から再現するため、answerCurrentQuestionは呼び直さない。
   */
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
      owner: {
        type: 'authenticated',
        userId,
      },
      config: { ...snapshot.session.config },
      questions: snapshot.session.questions.map((question) => ({
        ...question,
        choices: [...question.choices],
        keyTerms: question.keyTerms.map((keyTerm) => ({ ...keyTerm })),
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

    // 通常・復習とも既存の開始経路を通し、保存済みセッション自体は巻き戻さない。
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
    // 一覧へ戻った後も再開できるよう、モーダル状態だけを閉じて保存データは維持する。
    isRecoveryPromptVisible.value = false
    errorMessage.value = ''
  }

  const showRecoveryPrompt = (): void => {
    if (recoverableQuiz.value) {
      isRecoveryPromptVisible.value = true
    }
  }

  const markSessionHistorySaved = (): void => {
    // 復習追加の成功表示は、Netlify Functionへの履歴保存が完了した後だけ許可する。
    if (session.value?.isCompleted) {
      isSessionHistorySaved.value = true
    }
  }

  return {
    allQuestions,
    areQuestionsLoaded,
    session,
    isLoading,
    errorMessage,
    currentQuestion,
    currentDisplayChoices,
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
    canPersistSession,
    hasRecoverableQuiz,
    summary,
    ensureQuestionsLoaded,
    prefetchQuestions,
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
