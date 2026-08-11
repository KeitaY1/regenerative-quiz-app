import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  CONFIRMATION_TEST_CATEGORIES,
  CONFIRMATION_TEST_QUESTION_COUNT,
  CONFIRMATION_TEST_QUESTION_TYPES,
  CONFIRMATION_TEST_SAMPLING_VERSION,
  sampleConfirmationTestQuestions,
  type ConfirmationTestCategory,
  type ConfirmationTestQuestionType,
  type SamplingCandidate,
} from '../netlify/functions/_shared/confirmationTestSampling'

type RawQuestion = {
  id: number
  category: ConfirmationTestCategory
  questionType: ConfirmationTestQuestionType
}

const loadCandidates = (): SamplingCandidate[] => {
  const directory = join(process.cwd(), 'public/data/questions')
  return readdirSync(directory)
    .filter((fileName) => fileName.endsWith('.json'))
    .sort()
    .flatMap(
      (fileName) => JSON.parse(readFileSync(join(directory, fileName), 'utf8')) as RawQuestion[],
    )
    .map((question, index) => ({
      questionId: index + 1,
      revisionId: `revision-${question.category}-${question.id}`,
      category: question.category,
      questionType: question.questionType,
    }))
}

const createCandidates = (
  count: number,
  category: ConfirmationTestCategory = 'cell_basics',
  startingQuestionId = 1,
): SamplingCandidate[] => {
  return Array.from({ length: count }, (_, index) => {
    const questionId = startingQuestionId + index
    return {
      questionId,
      revisionId: `revision-${questionId}`,
      category,
      questionType:
        CONFIRMATION_TEST_QUESTION_TYPES[index % CONFIRMATION_TEST_QUESTION_TYPES.length],
    }
  })
}

const toQuestionRevisionPairs = (questions: readonly SamplingCandidate[]) => {
  return questions.map(({ questionId, revisionId }) => ({ questionId, revisionId }))
}

test('現在の問題母集団からSampling Version 2で一意な50問を生成する', () => {
  const result = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates: loadCandidates(),
    weekKey: '2026-08-10',
  })

  assert.equal(result.questions.length, CONFIRMATION_TEST_QUESTION_COUNT)
  assert.equal(
    new Set(result.questions.map((question) => question.questionId)).size,
    CONFIRMATION_TEST_QUESTION_COUNT,
  )
  assert.equal(result.samplingVersion, CONFIRMATION_TEST_SAMPLING_VERSION)
  assert.equal(result.samplingVersion, 2)
})

test('同じweekKeyと候補集合なら入力順に関係なくQuestion/Revision順まで一致する', () => {
  const candidates = loadCandidates()
  const originalOrder = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-10',
  })
  const reverseOrder = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates: [...candidates].reverse(),
    weekKey: '2026-08-10',
  })

  assert.deepEqual(
    toQuestionRevisionPairs(reverseOrder.questions),
    toQuestionRevisionPairs(originalOrder.questions),
  )
})

test('inactiveカテゴリの候補を抽出しない', () => {
  const inactiveCategory: ConfirmationTestCategory = 'troubleshooting'
  const activeCategories = CONFIRMATION_TEST_CATEGORIES.filter(
    (category) => category !== inactiveCategory,
  )
  const result = sampleConfirmationTestQuestions({
    activeCategories,
    candidates: loadCandidates(),
    weekKey: '2026-08-10',
  })

  assert.equal(result.questions.length, CONFIRMATION_TEST_QUESTION_COUNT)
  assert.equal(
    result.questions.some((question) => question.category === inactiveCategory),
    false,
  )
})

test('複数カテゴリがinactiveでもactive側のeligible候補が50問以上なら生成する', () => {
  const activeCategories = CONFIRMATION_TEST_CATEGORIES.slice(0, 2)
  const result = sampleConfirmationTestQuestions({
    activeCategories,
    candidates: loadCandidates(),
    weekKey: '2026-08-10',
  })

  assert.equal(result.questions.length, CONFIRMATION_TEST_QUESTION_COUNT)
  assert.ok(result.questions.every((question) => activeCategories.includes(question.category)))
})

test('activeCategoriesが空なら生成に失敗する', () => {
  assert.throws(() =>
    sampleConfirmationTestQuestions({
      activeCategories: [],
      candidates: loadCandidates(),
      weekKey: '2026-08-10',
    }),
  )
})

test('active側のeligible候補が49問以下なら生成に失敗する', () => {
  const inactiveCandidates = createCandidates(10, 'troubleshooting', 100)

  assert.throws(() =>
    sampleConfirmationTestQuestions({
      activeCategories: ['cell_basics'],
      candidates: [...createCandidates(49), ...inactiveCandidates],
      weekKey: '2026-08-10',
    }),
  )
})

test('active側の候補に同じQuestion IDが複数あれば生成に失敗する', () => {
  const candidates = createCandidates(CONFIRMATION_TEST_QUESTION_COUNT)
  const duplicateQuestion = {
    ...candidates[0],
    revisionId: 'duplicate-question-revision',
  }

  assert.throws(() =>
    sampleConfirmationTestQuestions({
      activeCategories: ['cell_basics'],
      candidates: [...candidates, duplicateQuestion],
      weekKey: '2026-08-10',
    }),
  )
})

test('eligible候補がちょうど50問なら全候補を一意に採用する', () => {
  const candidates = createCandidates(CONFIRMATION_TEST_QUESTION_COUNT)
  const result = sampleConfirmationTestQuestions({
    activeCategories: ['cell_basics'],
    candidates,
    weekKey: '2026-08-10',
  })

  assert.equal(result.questions.length, CONFIRMATION_TEST_QUESTION_COUNT)
  assert.equal(
    new Set(result.questions.map((question) => question.questionId)).size,
    CONFIRMATION_TEST_QUESTION_COUNT,
  )
  assert.deepEqual(
    new Set(result.questions.map((question) => question.questionId)),
    new Set(candidates.map((candidate) => candidate.questionId)),
  )
})

test('activeカテゴリごとの最低出題数を要求せず、結果が0問のカテゴリがあっても生成する', () => {
  const result = sampleConfirmationTestQuestions({
    activeCategories: ['cell_basics', 'troubleshooting'],
    candidates: createCandidates(CONFIRMATION_TEST_QUESTION_COUNT, 'cell_basics'),
    weekKey: '2026-08-10',
  })

  assert.equal(result.questions.length, CONFIRMATION_TEST_QUESTION_COUNT)
  assert.ok(result.questions.every((question) => question.category === 'cell_basics'))
  assert.equal(
    result.questions.some((question) => question.category === 'troubleshooting'),
    false,
  )
})
