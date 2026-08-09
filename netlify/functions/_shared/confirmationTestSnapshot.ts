import { Prisma } from '../../../generated/prisma/client'
import type {
  ConfirmationTestCategory,
  ConfirmationTestQuestionType,
} from './confirmationTestSampling'
import {
  isConfirmationTestCategory,
  isConfirmationTestQuestionType,
} from './confirmationTestSampling'
import {
  isNonEmptyString,
  isPositiveInt32,
  isPositiveInteger,
  isRecord,
  isUuid,
} from './validation'

export type ConfirmationTestQuestionSnapshot = {
  id: number
  sourceId: number
  revisionId: string
  revisionNumber: number
  category: ConfirmationTestCategory
  questionType: ConfirmationTestQuestionType
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  keyTerms: Array<{ term: string; reading?: string; description: string }>
  wrongChoiceExplanation: Record<string, string>
}

const parseStringArray = (value: unknown): string[] | null => {
  return Array.isArray(value) &&
    value.length === 4 &&
    value.every((entry) => isNonEmptyString(entry))
    ? value
    : null
}

const parseKeyTerms = (
  value: unknown,
): Array<{ term: string; reading?: string; description: string }> | null => {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) return null

  const terms = new Set<string>()
  const keyTerms = value.flatMap((entry) => {
    if (
      !isRecord(entry) ||
      !isNonEmptyString(entry.term) ||
      !isNonEmptyString(entry.description) ||
      (entry.reading !== undefined && !isNonEmptyString(entry.reading)) ||
      (typeof entry.reading === 'string' && /[()（）]/u.test(entry.reading)) ||
      terms.has(entry.term.trim())
    ) {
      return []
    }

    terms.add(entry.term.trim())
    return [
      {
        term: entry.term,
        ...(entry.reading === undefined ? {} : { reading: entry.reading }),
        description: entry.description,
      },
    ]
  })

  return keyTerms.length === value.length ? keyTerms : null
}

const parseWrongChoiceExplanation = (value: unknown): Record<string, string> | null => {
  if (!isRecord(value)) return null

  const entries = Object.entries(value)
  const explanations: Record<string, string> = {}
  for (const [label, explanation] of entries) {
    if (!['A', 'B', 'C', 'D'].includes(label) || typeof explanation !== 'string') {
      return null
    }
    explanations[label] = explanation
  }

  return explanations
}

export const parseConfirmationTestQuestionSnapshot = (
  value: unknown,
): ConfirmationTestQuestionSnapshot => {
  if (!isRecord(value)) throw new Error('確認テスト問題スナップショットが不正です。')

  const choices = parseStringArray(value.choices)
  const keyTerms = parseKeyTerms(value.keyTerms)
  const wrongChoiceExplanation = parseWrongChoiceExplanation(value.wrongChoiceExplanation)

  if (
    !isPositiveInt32(value.id) ||
    !isPositiveInt32(value.sourceId) ||
    !isUuid(value.revisionId) ||
    !isPositiveInteger(value.revisionNumber) ||
    !isConfirmationTestCategory(value.category) ||
    !isConfirmationTestQuestionType(value.questionType) ||
    !isNonEmptyString(value.question) ||
    !choices ||
    typeof value.answerIndex !== 'number' ||
    !Number.isInteger(value.answerIndex) ||
    value.answerIndex < 0 ||
    value.answerIndex >= choices.length ||
    value.answerIndex > 3 ||
    !isNonEmptyString(value.explanation) ||
    !keyTerms ||
    !wrongChoiceExplanation
  ) {
    throw new Error('確認テスト問題スナップショットが不正です。')
  }

  return {
    id: value.id,
    sourceId: value.sourceId,
    revisionId: value.revisionId,
    revisionNumber: value.revisionNumber,
    category: value.category,
    questionType: value.questionType,
    question: value.question,
    choices,
    answerIndex: value.answerIndex,
    explanation: value.explanation,
    keyTerms,
    wrongChoiceExplanation,
  }
}

export const createConfirmationTestQuestionSnapshot = (revision: {
  id: string
  revisionNumber: number
  questionId: number
  categoryCode: string
  questionType: string
  questionText: string
  choices: Prisma.JsonValue
  correctAnswerIndex: number
  explanation: string
  keyTerms: Prisma.JsonValue
  wrongChoiceExplanations: Prisma.JsonValue
  question: { sourceId: number }
}): Prisma.InputJsonObject => {
  const choices = parseStringArray(revision.choices)
  const keyTerms = parseKeyTerms(revision.keyTerms)
  const wrongChoiceExplanation = parseWrongChoiceExplanation(revision.wrongChoiceExplanations)

  if (
    !choices ||
    !keyTerms ||
    !wrongChoiceExplanation ||
    !isConfirmationTestCategory(revision.categoryCode) ||
    !isConfirmationTestQuestionType(revision.questionType)
  ) {
    throw new Error('問題revisionを確認テスト用に固定できません。')
  }

  const snapshot = {
    id: revision.questionId,
    sourceId: revision.question.sourceId,
    revisionId: revision.id,
    revisionNumber: revision.revisionNumber,
    category: revision.categoryCode,
    questionType: revision.questionType,
    question: revision.questionText,
    choices,
    answerIndex: revision.correctAnswerIndex,
    explanation: revision.explanation,
    keyTerms,
    wrongChoiceExplanation,
  }

  // 新規Week保存前と既存Week取得時で、snapshot単体の検証基準を一致させる。
  parseConfirmationTestQuestionSnapshot(snapshot)
  return snapshot
}
