/*
 * Prismaの学習履歴モデルをクライアント公開用の履歴形式へ変換する。
 * DBのJSONスナップショットは実行時に検証し、不正な内容をQuestionとして公開しない。
 */
import type { Prisma } from '../../../generated/prisma/client'
import { isNonEmptyString, isPositiveInt32, isRecord } from './validation'

// 履歴取得では回答順もAPI仕様の一部となるため、常にorder昇順で読み込んだ型を使う。
export type QuizSessionWithAnswers = Prisma.QuizSessionGetPayload<{
  include: {
    answers: {
      orderBy: {
        order: 'asc'
      }
    }
  }
}>

// 回答時点の問題内容を再現するため、QuizAnswer.questionSnapshotへ保存する構造。
type QuestionSnapshot = {
  id: number
  sourceId: number
  revisionId: string
  category:
    | 'cell_basics'
    | 'culture_environment'
    | 'basic_operations'
    | 'state_evaluation'
    | 'troubleshooting'
  questionType:
    | 'term_identification'
    | 'definition_selection'
    | 'reason_understanding'
    | 'condition_judgment'
    | 'result_prediction'
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  keyTerms: Array<{
    term: string
    reading?: string
    description: string
  }>
  wrongChoiceExplanation?: Record<string, string>
}

const QUESTION_CATEGORIES: QuestionSnapshot['category'][] = [
  'cell_basics',
  'culture_environment',
  'basic_operations',
  'state_evaluation',
  'troubleshooting',
]

const QUESTION_TYPES: QuestionSnapshot['questionType'][] = [
  'term_identification',
  'definition_selection',
  'reason_understanding',
  'condition_judgment',
  'result_prediction',
]

const isStringRecord = (value: unknown): value is Record<string, string> => {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string')
}

const isKeyTerms = (value: unknown): value is QuestionSnapshot['keyTerms'] => {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) {
    return false
  }

  const terms = new Set<string>()

  for (const entry of value) {
    if (
      !isRecord(entry) ||
      !isNonEmptyString(entry.term) ||
      !isNonEmptyString(entry.description) ||
      (entry.reading !== undefined && !isNonEmptyString(entry.reading)) ||
      (typeof entry.reading === 'string' && /[()（）]/u.test(entry.reading))
    ) {
      return false
    }

    const normalizedTerm = entry.term.trim()

    if (terms.has(normalizedTerm)) {
      return false
    }

    terms.add(normalizedTerm)
  }

  return true
}

/** Prisma.JsonValueを、画面がQuestionとして安全に利用できる構造か検証する。 */
const isQuestionSnapshot = (value: unknown): value is QuestionSnapshot => {
  if (!isRecord(value)) {
    return false
  }

  const choices = value.choices
  const answerIndex = value.answerIndex

  return (
    isPositiveInt32(value.id) &&
    isPositiveInt32(value.sourceId) &&
    isNonEmptyString(value.revisionId) &&
    QUESTION_CATEGORIES.some((category) => category === value.category) &&
    QUESTION_TYPES.some((questionType) => questionType === value.questionType) &&
    isNonEmptyString(value.question) &&
    Array.isArray(choices) &&
    choices.length > 0 &&
    choices.every(isNonEmptyString) &&
    typeof answerIndex === 'number' &&
    Number.isInteger(answerIndex) &&
    answerIndex >= 0 &&
    answerIndex < choices.length &&
    isNonEmptyString(value.explanation) &&
    isKeyTerms(value.keyTerms) &&
    (value.wrongChoiceExplanation === undefined || isStringRecord(value.wrongChoiceExplanation))
  )
}

/** セッションと回答行を、日付・集計値・検証済みスナップショットを含む履歴へ変換する。 */
export const mapQuizSessionToHistory = (session: QuizSessionWithAnswers) => {
  const answers = session.answers.map((answer) => {
    // 破損したJSONではスナップショットだけを省略し、回答行自体は残す。
    const snapshot = isQuestionSnapshot(answer.questionSnapshot)
      ? answer.questionSnapshot
      : undefined

    return {
      questionId: answer.questionId,
      selectedAnswerIndex: answer.selectedAnswerIndex,
      answerIndex: answer.correctAnswerIndex,
      isCorrect: answer.isCorrect,
      answeredAt: answer.answeredAt.toISOString(),
      order: answer.order,
      question: snapshot,
    }
  })

  // カテゴリは検証を通過した回答時点のスナップショットから重複なく復元する。
  const categories = [
    ...new Set(answers.flatMap((answer) => (answer.question ? [answer.question.category] : []))),
  ]

  // 保存済み件数を基準にし、回答行の欠損があってもセッション集計との整合を保つ。
  const correctRate =
    session.questionCount === 0
      ? 0
      : Math.round((session.correctCount / session.questionCount) * 100)

  return {
    id: session.id,
    sessionId: session.id,
    mode: session.mode,
    completedAt: session.completedAt.toISOString(),
    categories,
    questionCount: session.questionCount,
    correctCount: session.correctCount,
    correctRate,
    answers,
  }
}
