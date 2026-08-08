/*
 * タブ単位の進行中クイズをsessionStorageへ保存し、unknownから検証して復元する。
 * 問題スナップショットも保持し、再読み込み後に再抽選や別revisionへの置換を行わない。
 */
import { CHOICE_LABELS, QUESTION_CATEGORIES } from '@/constants/quiz'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { parseQuestionKeyTerms } from '@/services/quiz/questionKeyTermService'
import {
  IN_PROGRESS_QUIZ_VERSION,
  type InProgressQuizSnapshot,
  type QuizSessionScreen,
} from '@/types/inProgressQuiz'
import type {
  Question,
  QuestionCategory,
  QuestionType,
  WrongChoiceExplanation,
} from '@/types/question'
import {
  CHOICE_ORDER_VERSION,
  type ChoiceOrderVersion,
  type QuizAnswer,
  type QuizMode,
  type QuizStartConfig,
} from '@/types/quiz'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_SESSION_ID_LENGTH = 100
const MAX_QUESTION_COUNT = 32_767

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isNonEmptyString = (value: unknown): value is string => {
  return typeof value === 'string' && Boolean(value.trim())
}

const isValidDateText = (value: unknown): value is string => {
  return isNonEmptyString(value) && !Number.isNaN(new Date(value).getTime())
}

const isQuestionCategory = (value: unknown): value is QuestionCategory => {
  return typeof value === 'string' && QUESTION_CATEGORIES.some((category) => category === value)
}

const isQuestionType = (value: unknown): value is QuestionType => {
  return (
    value === 'term_identification' ||
    value === 'definition_selection' ||
    value === 'reason_understanding' ||
    value === 'condition_judgment' ||
    value === 'result_prediction'
  )
}

const isQuizMode = (value: unknown): value is QuizMode => {
  return value === 'normal' || value === 'review' || value === 'mistake_review'
}

const isQuizSessionScreen = (value: unknown): value is QuizSessionScreen => {
  return value === 'question' || value === 'explanation'
}

const isChoiceOrderVersion = (value: unknown): value is ChoiceOrderVersion | undefined => {
  return value === undefined || value === CHOICE_ORDER_VERSION
}

const parseWrongChoiceExplanation = (value: unknown): WrongChoiceExplanation | undefined | null => {
  if (value === undefined) {
    return undefined
  }

  if (!isRecord(value)) {
    return null
  }

  const explanations: WrongChoiceExplanation = {}

  for (const label of CHOICE_LABELS) {
    const explanation = value[label]

    if (explanation === undefined) {
      continue
    }

    if (typeof explanation !== 'string') {
      return null
    }

    explanations[label] = explanation
  }

  return explanations
}

const parseQuestion = (value: unknown): Question | null => {
  if (!isRecord(value)) {
    return null
  }

  const {
    id,
    sourceId,
    revisionId,
    category,
    questionType,
    question,
    choices,
    answerIndex,
    explanation,
    keyTerms,
    wrongChoiceExplanation,
  } = value

  const parsedWrongChoiceExplanation = parseWrongChoiceExplanation(wrongChoiceExplanation)
  const parsedKeyTerms = parseQuestionKeyTerms(keyTerms)

  if (
    typeof id !== 'number' ||
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    typeof sourceId !== 'number' ||
    !Number.isSafeInteger(sourceId) ||
    sourceId <= 0 ||
    !isNonEmptyString(revisionId) ||
    !UUID_PATTERN.test(revisionId) ||
    !isQuestionCategory(category) ||
    !isQuestionType(questionType) ||
    Object.prototype.hasOwnProperty.call(value, 'theme') ||
    Object.prototype.hasOwnProperty.call(value, 'difficulty') ||
    !isNonEmptyString(question) ||
    !Array.isArray(choices) ||
    choices.length !== CHOICE_LABELS.length ||
    !choices.every((choice) => typeof choice === 'string' && Boolean(choice.trim())) ||
    typeof answerIndex !== 'number' ||
    !Number.isInteger(answerIndex) ||
    answerIndex < 0 ||
    answerIndex >= choices.length ||
    typeof explanation !== 'string' ||
    parsedKeyTerms === null ||
    parsedWrongChoiceExplanation === null
  ) {
    return null
  }

  return {
    id,
    sourceId,
    revisionId,
    category,
    questionType,
    question,
    choices,
    answerIndex,
    explanation,
    keyTerms: parsedKeyTerms,
    ...(parsedWrongChoiceExplanation === undefined
      ? {}
      : { wrongChoiceExplanation: parsedWrongChoiceExplanation }),
  }
}

const parseConfig = (value: unknown): QuizStartConfig | null => {
  if (!isRecord(value)) {
    return null
  }

  const { category, questionCount } = value

  if (
    !(category === 'all' || isQuestionCategory(category)) ||
    Object.prototype.hasOwnProperty.call(value, 'theme') ||
    Object.prototype.hasOwnProperty.call(value, 'difficulty') ||
    typeof questionCount !== 'number' ||
    !Number.isInteger(questionCount) ||
    questionCount <= 0 ||
    questionCount > MAX_QUESTION_COUNT
  ) {
    return null
  }

  return {
    category,
    questionCount,
  }
}

const parseAnswer = (
  value: unknown,
  questionById: ReadonlyMap<number, Question>,
): QuizAnswer | null => {
  if (!isRecord(value)) {
    return null
  }

  const { questionId, selectedAnswerIndex, answerIndex, isCorrect, answeredAt } = value

  if (
    typeof questionId !== 'number' ||
    !Number.isSafeInteger(questionId) ||
    typeof selectedAnswerIndex !== 'number' ||
    !Number.isInteger(selectedAnswerIndex) ||
    typeof answerIndex !== 'number' ||
    !Number.isInteger(answerIndex) ||
    typeof isCorrect !== 'boolean' ||
    !isValidDateText(answeredAt)
  ) {
    return null
  }

  const question = questionById.get(questionId)

  if (
    !question ||
    selectedAnswerIndex < 0 ||
    selectedAnswerIndex >= question.choices.length ||
    answerIndex !== question.answerIndex ||
    isCorrect !== (selectedAnswerIndex === answerIndex)
  ) {
    return null
  }

  return {
    questionId,
    selectedAnswerIndex,
    answerIndex,
    isCorrect,
    answeredAt,
  }
}

/**
 * sessionStorage由来のunknownを、問題順・回答数・採点結果まで整合する場合だけ復元する。
 * 型が似ていても画面段階と回答状態が矛盾するデータは、Storeへ渡さない。
 */
export const parseInProgressQuizSnapshot = (value: unknown): InProgressQuizSnapshot | null => {
  if (
    !isRecord(value) ||
    value.version !== IN_PROGRESS_QUIZ_VERSION ||
    !isNonEmptyString(value.userId) ||
    !UUID_PATTERN.test(value.userId) ||
    !isValidDateText(value.savedAt) ||
    !isQuizSessionScreen(value.screen) ||
    !isRecord(value.session)
  ) {
    return null
  }

  const {
    id,
    mode,
    choiceOrderVersion,
    startedAt,
    config: configValue,
    questions: questionValues,
    answers: answerValues,
    currentIndex,
    selectedAnswerIndex,
  } = value.session

  const config = parseConfig(configValue)

  if (
    !isNonEmptyString(id) ||
    id.length > MAX_SESSION_ID_LENGTH ||
    !isQuizMode(mode) ||
    !isChoiceOrderVersion(choiceOrderVersion) ||
    !isValidDateText(startedAt) ||
    !config ||
    !Array.isArray(questionValues) ||
    questionValues.length === 0 ||
    questionValues.length !== config.questionCount ||
    !Array.isArray(answerValues) ||
    typeof currentIndex !== 'number' ||
    !Number.isInteger(currentIndex) ||
    currentIndex < 0 ||
    currentIndex >= questionValues.length ||
    !(
      selectedAnswerIndex === null ||
      (typeof selectedAnswerIndex === 'number' && Number.isInteger(selectedAnswerIndex))
    )
  ) {
    return null
  }

  const questions = questionValues.map(parseQuestion)

  if (questions.some((question) => question === null)) {
    return null
  }

  const parsedQuestions = questions.filter((question): question is Question => question !== null)
  const questionIds = parsedQuestions.map((question) => question.id)

  if (new Set(questionIds).size !== questionIds.length) {
    return null
  }

  const currentQuestion = parsedQuestions[currentIndex]

  if (
    selectedAnswerIndex !== null &&
    (selectedAnswerIndex < 0 || selectedAnswerIndex >= currentQuestion.choices.length)
  ) {
    return null
  }

  const questionById = new Map(parsedQuestions.map((question) => [question.id, question]))
  const answers = answerValues.map((answer) => parseAnswer(answer, questionById))

  if (answers.some((answer) => answer === null)) {
    return null
  }

  const parsedAnswers = answers.filter((answer): answer is QuizAnswer => answer !== null)
  // 回答画面では現在問が未確定、解説画面では現在問まで確定済みである必要がある。
  const expectedAnswerCount = value.screen === 'explanation' ? currentIndex + 1 : currentIndex

  if (
    parsedAnswers.length !== expectedAnswerCount ||
    new Set(parsedAnswers.map((answer) => answer.questionId)).size !== parsedAnswers.length ||
    parsedAnswers.some((answer, index) => answer.questionId !== parsedQuestions[index].id)
  ) {
    return null
  }

  const currentAnswer = parsedAnswers[currentIndex]

  if (
    value.screen === 'explanation' &&
    (!currentAnswer || selectedAnswerIndex !== currentAnswer.selectedAnswerIndex)
  ) {
    return null
  }

  return {
    version: IN_PROGRESS_QUIZ_VERSION,
    userId: value.userId,
    savedAt: value.savedAt,
    screen: value.screen,
    session: {
      id,
      mode,
      ...(choiceOrderVersion === undefined ? {} : { choiceOrderVersion }),
      startedAt,
      config,
      questions: parsedQuestions,
      answers: parsedAnswers,
      currentIndex,
      selectedAnswerIndex,
    },
  }
}

const getSessionStorage = (): Storage | null => {
  if (typeof window === 'undefined') {
    return null
  }

  return window.sessionStorage
}

const removeStoredSnapshot = (storage: Storage): void => {
  storage.removeItem(STORAGE_KEYS.IN_PROGRESS_QUIZ)
  storage.removeItem(STORAGE_KEYS.LEGACY_IN_PROGRESS_QUIZ)
}

const removeInProgressQuiz = (): void => {
  try {
    const storage = getSessionStorage()

    if (storage) {
      removeStoredSnapshot(storage)
    }
  } catch (error) {
    console.warn('[inProgressQuizRepository] 進行中クイズを削除できませんでした。', error)
  }
}

export const inProgressQuizRepository = {
  /**
   * 現在ユーザーと形式の両方が一致するデータだけを返す。
   * 不正データや別ユーザーのデータは、後続画面で再利用されないよう同時に破棄する。
   */
  loadForUser(userId: string): InProgressQuizSnapshot | null {
    try {
      const storage = getSessionStorage()

      if (!storage) {
        return null
      }

      // 旧保存形式は現在キーへ変換せず破棄し、廃止済み条件の復元を防ぐ。
      storage.removeItem(STORAGE_KEYS.LEGACY_IN_PROGRESS_QUIZ)

      const serializedSnapshot = storage.getItem(STORAGE_KEYS.IN_PROGRESS_QUIZ)

      if (!serializedSnapshot) {
        return null
      }

      // JSON.parseの結果はブラウザ上で改変可能なため、型アサーションせず全体を検証する。
      const parsedJson: unknown = JSON.parse(serializedSnapshot)
      const snapshot = parseInProgressQuizSnapshot(parsedJson)

      if (!snapshot || snapshot.userId !== userId) {
        removeStoredSnapshot(storage)
        return null
      }

      return snapshot
    } catch (error) {
      console.warn(
        '[inProgressQuizRepository] 進行中クイズを復元できないため、保存データを無効化します。',
        error,
      )

      removeInProgressQuiz()
      return null
    }
  },

  save(snapshot: InProgressQuizSnapshot): boolean {
    try {
      const storage = getSessionStorage()

      if (!storage) {
        return false
      }

      // 保存不能でも回答操作は継続できるよう、例外ではなく成否だけをStoreへ返す。
      storage.removeItem(STORAGE_KEYS.LEGACY_IN_PROGRESS_QUIZ)
      storage.setItem(STORAGE_KEYS.IN_PROGRESS_QUIZ, JSON.stringify(snapshot))
      return true
    } catch (error) {
      console.warn('[inProgressQuizRepository] 進行中クイズを保存できませんでした。', error)
      return false
    }
  },

  remove: removeInProgressQuiz,
}
