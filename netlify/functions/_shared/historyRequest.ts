import {
  DifficultyFilter,
  QuizMode,
  QuizThemeFilter,
  type DifficultyFilter as DifficultyFilterValue,
  type QuizMode as QuizModeValue,
  type QuizThemeFilter as QuizThemeFilterValue,
} from '../../../generated/prisma/client'
import { FunctionError } from './functionError'
import { isNonEmptyString, isPositiveInt32, isPositiveInteger, isRecord } from './validation'

const MAX_SMALL_INT = 32_767
const MAX_SESSION_ID_LENGTH = 100
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type SaveHistoryAnswer = {
  questionId: number
  revisionId?: string
  selectedAnswerIndex: number
  answeredAt: Date
  order: number
}

export type SaveHistoryInput = {
  sessionId: string
  mode: QuizModeValue
  startedAt: Date
  completedAt: Date
  config: {
    theme: QuizThemeFilterValue
    difficulty: DifficultyFilterValue
    questionCount: number
  }
  answers: SaveHistoryAnswer[]
}

const invalidRequest = (): never => {
  throw new FunctionError('INVALID_REQUEST')
}

const parseDate = (value: unknown): Date => {
  if (!isNonEmptyString(value)) {
    return invalidRequest()
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return invalidRequest()
  }

  return date
}

const isQuizMode = (value: unknown): value is QuizModeValue => {
  return typeof value === 'string' && Object.values(QuizMode).some((mode) => mode === value)
}

const isQuizThemeFilter = (value: unknown): value is QuizThemeFilterValue => {
  return (
    typeof value === 'string' && Object.values(QuizThemeFilter).some((theme) => theme === value)
  )
}

const isDifficultyFilter = (value: unknown): value is DifficultyFilterValue => {
  return (
    typeof value === 'string' &&
    Object.values(DifficultyFilter).some((difficulty) => difficulty === value)
  )
}

const parseAnswer = (value: unknown): SaveHistoryAnswer => {
  if (!isRecord(value)) {
    return invalidRequest()
  }

  const { questionId, revisionId, selectedAnswerIndex, answeredAt, order } = value

  if (
    !isPositiveInt32(questionId) ||
    (revisionId !== undefined &&
      (!isNonEmptyString(revisionId) || !UUID_PATTERN.test(revisionId))) ||
    typeof selectedAnswerIndex !== 'number' ||
    !Number.isInteger(selectedAnswerIndex) ||
    selectedAnswerIndex < 0 ||
    selectedAnswerIndex > 3 ||
    !isPositiveInteger(order) ||
    order > MAX_SMALL_INT
  ) {
    return invalidRequest()
  }

  return {
    questionId,
    ...(revisionId === undefined ? {} : { revisionId }),
    selectedAnswerIndex,
    answeredAt: parseDate(answeredAt),
    order,
  }
}

export const parseSaveHistoryRequest = (value: unknown): SaveHistoryInput => {
  if (!isRecord(value) || !isRecord(value.config)) {
    return invalidRequest()
  }

  const { sessionId, mode, startedAt, completedAt, config, answers } = value

  if (
    !isNonEmptyString(sessionId) ||
    sessionId.length > MAX_SESSION_ID_LENGTH ||
    !isQuizMode(mode) ||
    !isQuizThemeFilter(config.theme) ||
    !isDifficultyFilter(config.difficulty) ||
    !isPositiveInteger(config.questionCount) ||
    config.questionCount > MAX_SMALL_INT ||
    !Array.isArray(answers) ||
    answers.length === 0 ||
    answers.length !== config.questionCount
  ) {
    return invalidRequest()
  }

  const parsedAnswers = answers.map(parseAnswer)
  const questionIds = parsedAnswers.map((answer) => answer.questionId)
  const orders = parsedAnswers.map((answer) => answer.order)

  if (new Set(questionIds).size !== questionIds.length || new Set(orders).size !== orders.length) {
    return invalidRequest()
  }

  return {
    sessionId,
    mode,
    startedAt: parseDate(startedAt),
    completedAt: parseDate(completedAt),
    config: {
      theme: config.theme,
      difficulty: config.difficulty,
      questionCount: config.questionCount,
    },
    answers: parsedAnswers,
  }
}
