/*
 * 学習履歴保存APIのJSON入力を検証し、DB保存用の値へ変換する。
 * HTTPボディはunknownから扱い、Prismaの制約を超える値や回答順の重複を保存前に拒否する。
 */
import {
  QuizMode,
  QuizCategoryFilter,
  type QuizMode as QuizModeValue,
  type QuizCategoryFilter as QuizCategoryFilterValue,
} from '../../../generated/prisma/client'
import { FunctionError } from './functionError'
import { isNonEmptyString, isPositiveInt32, isPositiveInteger, isRecord } from './validation'

// QuizSession/QuizAnswerのSmallInt列と、セッションID列のDB制約に合わせた上限。
const MAX_SMALL_INT = 32_767
const MAX_SESSION_ID_LENGTH = 100
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type SaveHistoryAnswer = {
  questionId: number
  revisionId: string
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
    category: QuizCategoryFilterValue
    questionCount: number
  }
  answers: SaveHistoryAnswer[]
}

// 検証失敗を同じ業務エラーへ集約し、HTTPレスポンスの決定は共通処理へ委ねる。
const invalidRequest = (): never => {
  throw new FunctionError('INVALID_REQUEST')
}

/** ISO文字列などDateが解釈できる入力だけを、有効なDateへ変換する。 */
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

// 生成済みPrisma enumを基準にし、クライアント側の型だけを信用しない。
const isQuizMode = (value: unknown): value is QuizModeValue => {
  return typeof value === 'string' && Object.values(QuizMode).some((mode) => mode === value)
}

const isQuizCategoryFilter = (value: unknown): value is QuizCategoryFilterValue => {
  return (
    typeof value === 'string' &&
    Object.values(QuizCategoryFilter).some((category) => category === value)
  )
}

/** 1回答分のID・選択肢index・回答順・日時を検証する。 */
const parseAnswer = (value: unknown): SaveHistoryAnswer => {
  if (!isRecord(value)) {
    return invalidRequest()
  }

  const { questionId, revisionId, selectedAnswerIndex, answeredAt, order } = value

  if (
    !isPositiveInt32(questionId) ||
    !isNonEmptyString(revisionId) ||
    !UUID_PATTERN.test(revisionId) ||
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
    revisionId,
    selectedAnswerIndex,
    answeredAt: parseDate(answeredAt),
    order,
  }
}

/**
 * 履歴保存リクエスト全体を検証し、文字列の日付をDateへ変換する。
 * 問題数と回答数、問題IDと回答順の一意性もここで保証する。
 */
export const parseSaveHistoryRequest = (value: unknown): SaveHistoryInput => {
  if (!isRecord(value) || !isRecord(value.config)) {
    return invalidRequest()
  }

  const { sessionId, mode, startedAt, completedAt, config, answers } = value

  if (
    !isNonEmptyString(sessionId) ||
    sessionId.length > MAX_SESSION_ID_LENGTH ||
    !isQuizMode(mode) ||
    // 廃止済み条件を併記した入力も受理せず、新しいAPI契約を曖昧にしない。
    Object.prototype.hasOwnProperty.call(config, 'theme') ||
    Object.prototype.hasOwnProperty.call(config, 'difficulty') ||
    !isQuizCategoryFilter(config.category) ||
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

  // 同じ問題の二重回答や回答順の衝突は、履歴の再現順を曖昧にするため拒否する。
  if (new Set(questionIds).size !== questionIds.length || new Set(orders).size !== orders.length) {
    return invalidRequest()
  }

  return {
    sessionId,
    mode,
    startedAt: parseDate(startedAt),
    completedAt: parseDate(completedAt),
    config: {
      category: config.category,
      questionCount: config.questionCount,
    },
    answers: parsedAnswers,
  }
}
