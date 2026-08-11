import { QUESTION_CATEGORY_CODES } from '../../../shared/questionCategories'

export const CONFIRMATION_TEST_QUESTION_COUNT = 50
export const CONFIRMATION_TEST_SAMPLING_VERSION = 2
export const SUPPORTED_CONFIRMATION_TEST_SAMPLING_VERSIONS = [
  1,
  CONFIRMATION_TEST_SAMPLING_VERSION,
] as const

export const CONFIRMATION_TEST_CATEGORIES = QUESTION_CATEGORY_CODES

export const CONFIRMATION_TEST_QUESTION_TYPES = [
  'term_identification',
  'definition_selection',
  'reason_understanding',
  'condition_judgment',
  'result_prediction',
] as const

export type ConfirmationTestCategory = (typeof CONFIRMATION_TEST_CATEGORIES)[number]
export type ConfirmationTestQuestionType = (typeof CONFIRMATION_TEST_QUESTION_TYPES)[number]
export type ConfirmationTestSamplingVersion =
  (typeof SUPPORTED_CONFIRMATION_TEST_SAMPLING_VERSIONS)[number]

export type SamplingCandidate = {
  questionId: number
  revisionId: string
  category: ConfirmationTestCategory
  questionType: ConfirmationTestQuestionType
}

export type SamplingResult<T extends SamplingCandidate> = {
  questions: T[]
  samplingVersion: typeof CONFIRMATION_TEST_SAMPLING_VERSION
}

export const isConfirmationTestCategory = (value: unknown): value is ConfirmationTestCategory => {
  return CONFIRMATION_TEST_CATEGORIES.some((category) => category === value)
}

export const isConfirmationTestQuestionType = (
  value: unknown,
): value is ConfirmationTestQuestionType => {
  return CONFIRMATION_TEST_QUESTION_TYPES.some((questionType) => questionType === value)
}

export const isSupportedConfirmationTestSamplingVersion = (
  value: unknown,
): value is ConfirmationTestSamplingVersion => {
  return SUPPORTED_CONFIRMATION_TEST_SAMPLING_VERSIONS.some((version) => version === value)
}

const hashString = (value: string): number => {
  let hash = 0x811c9dc5

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }

  return hash >>> 0
}

const compareDeterministically = <T extends SamplingCandidate>(weekKey: string) => {
  return (left: T, right: T): number => {
    const leftHash = hashString(`${weekKey}:${left.questionId}:${left.revisionId}`)
    const rightHash = hashString(`${weekKey}:${right.questionId}:${right.revisionId}`)
    return leftHash - rightHash || left.questionId - right.questionId
  }
}

export const sampleConfirmationTestQuestions = <T extends SamplingCandidate>(input: {
  activeCategories: readonly ConfirmationTestCategory[]
  candidates: readonly T[]
  weekKey: string
}): SamplingResult<T> => {
  if (
    input.activeCategories.length === 0 ||
    new Set(input.activeCategories).size !== input.activeCategories.length ||
    input.activeCategories.some((category) => !isConfirmationTestCategory(category))
  ) {
    throw new Error('確認テストの対象カテゴリが不正です。')
  }

  const activeCategorySet = new Set(input.activeCategories)
  const activeCandidates = input.candidates.filter((candidate) =>
    activeCategorySet.has(candidate.category),
  )

  if (activeCandidates.length < CONFIRMATION_TEST_QUESTION_COUNT) {
    throw new Error('確認テストを作成するには50問以上が必要です。')
  }

  const uniqueQuestionIds = new Set(activeCandidates.map((candidate) => candidate.questionId))
  if (uniqueQuestionIds.size !== activeCandidates.length) {
    throw new Error('抽出候補に同じ問題が重複しています。')
  }

  const selected = [...activeCandidates]
    .sort(compareDeterministically<T>(input.weekKey))
    .slice(0, CONFIRMATION_TEST_QUESTION_COUNT)

  if (
    selected.length !== CONFIRMATION_TEST_QUESTION_COUNT ||
    new Set(selected.map((candidate) => candidate.questionId)).size !== selected.length
  ) {
    throw new Error('50問の一意な確認テスト問題を構成できませんでした。')
  }

  return {
    questions: selected,
    samplingVersion: CONFIRMATION_TEST_SAMPLING_VERSION,
  }
}
