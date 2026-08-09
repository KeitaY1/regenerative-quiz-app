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

const countBy = <K extends string>(values: readonly K[]): Record<K, number> => {
  return values.reduce(
    (counts, value) => {
      counts[value] = (counts[value] ?? 0) + 1
      return counts
    },
    {} as Record<K, number>,
  )
}

const allocateExpectedHamilton = <K extends string>(
  keys: readonly K[],
  weights: Readonly<Record<K, number>>,
  total: number,
): Record<K, number> => {
  const weightTotal = keys.reduce((sum, key) => sum + weights[key], 0)
  const quotas = keys.map((key) => ({ key, quota: (weights[key] / weightTotal) * total }))
  const allocations = Object.fromEntries(
    quotas.map(({ key, quota }) => [key, Math.floor(quota)]),
  ) as Record<K, number>
  let remaining = total - keys.reduce((sum, key) => sum + allocations[key], 0)

  for (const { key } of [...quotas].sort(
    (left, right) =>
      right.quota - Math.floor(right.quota) - (left.quota - Math.floor(left.quota)) ||
      keys.indexOf(left.key) - keys.indexOf(right.key),
  )) {
    if (remaining === 0) break
    allocations[key] += 1
    remaining -= 1
  }

  return allocations
}

const calculateExpectedCategoryTargets = (
  candidates: readonly SamplingCandidate[],
  activeCategories: readonly ConfirmationTestCategory[],
): Record<ConfirmationTestCategory, number> => {
  const remainingCounts = Object.fromEntries(
    CONFIRMATION_TEST_CATEGORIES.map((category) => [
      category,
      activeCategories.includes(category)
        ? candidates.filter((candidate) => candidate.category === category).length - 1
        : 0,
    ]),
  ) as Record<ConfirmationTestCategory, number>
  const allocations = allocateExpectedHamilton(
    activeCategories,
    remainingCounts,
    CONFIRMATION_TEST_QUESTION_COUNT - activeCategories.length,
  )

  return Object.fromEntries(
    CONFIRMATION_TEST_CATEGORIES.map((category) => [
      category,
      activeCategories.includes(category) ? allocations[category] + 1 : 0,
    ]),
  ) as Record<ConfirmationTestCategory, number>
}

const calculateExpectedQuestionTypeTargets = (
  candidates: readonly SamplingCandidate[],
): Record<ConfirmationTestQuestionType, number> => {
  const counts = Object.fromEntries(
    CONFIRMATION_TEST_QUESTION_TYPES.map((questionType) => [
      questionType,
      candidates.filter((candidate) => candidate.questionType === questionType).length,
    ]),
  ) as Record<ConfirmationTestQuestionType, number>
  const activeTypeCount = CONFIRMATION_TEST_QUESTION_TYPES.filter(
    (questionType) => counts[questionType] > 0,
  ).length
  const weights = Object.fromEntries(
    CONFIRMATION_TEST_QUESTION_TYPES.map((questionType) => [
      questionType,
      counts[questionType] === 0
        ? 0
        : 0.75 * (counts[questionType] / candidates.length) + 0.25 / activeTypeCount,
    ]),
  ) as Record<ConfirmationTestQuestionType, number>

  return allocateExpectedHamilton(
    CONFIRMATION_TEST_QUESTION_TYPES,
    weights,
    CONFIRMATION_TEST_QUESTION_COUNT,
  )
}

test('現在の母数から50問をカテゴリ比例・questionType 75:25平滑化で構成する', () => {
  const result = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates: loadCandidates(),
    weekKey: '2026-08-10',
  })

  assert.equal(result.samplingVersion, CONFIRMATION_TEST_SAMPLING_VERSION)
  assert.equal(result.samplingVersion, 1)
  assert.equal(result.questions.length, CONFIRMATION_TEST_QUESTION_COUNT)
  assert.equal(new Set(result.questions.map((question) => question.questionId)).size, 50)
  assert.deepEqual(result.categoryTargets, {
    cell_basics: 9,
    culture_environment: 10,
    basic_operations: 11,
    state_evaluation: 10,
    troubleshooting: 10,
  })
  assert.deepEqual(result.questionTypeTargets, {
    term_identification: 7,
    definition_selection: 8,
    reason_understanding: 10,
    condition_judgment: 15,
    result_prediction: 10,
  })
  assert.deepEqual(
    countBy(result.questions.map((question) => question.category)),
    result.categoryTargets,
  )
  assert.deepEqual(
    countBy(result.questions.map((question) => question.questionType)),
    result.questionTypeTargets,
  )
})

test('同じweekKeyと候補集合では選択と順序が安定する', () => {
  const candidates = loadCandidates()
  const first = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-10',
  })
  const second = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates: [...candidates].reverse(),
    weekKey: '2026-08-10',
  })
  assert.deepEqual(
    first.questions.map((question) => question.revisionId),
    second.questions.map((question) => question.revisionId),
  )
})

test('現在の250問相当の分布ではcategory/type目標を維持して前週重複を0件にする', () => {
  const candidates = loadCandidates()
  const previous = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-03',
  })
  const previousQuestionIds = new Set(
    previous.questions.map((question) => question.questionId),
  )
  const current = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-10',
    previousQuestionIds,
  })

  assert.equal(
    current.questions.filter((question) => previousQuestionIds.has(question.questionId)).length,
    0,
  )
  assert.deepEqual(
    countBy(current.questions.map((question) => question.category)),
    current.categoryTargets,
  )
  assert.deepEqual(
    countBy(current.questions.map((question) => question.questionType)),
    current.questionTypeTargets,
  )

  const repeated = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates: [...candidates].reverse(),
    weekKey: '2026-08-10',
    previousQuestionIds,
  })
  assert.deepEqual(
    repeated.questions.map((question) => question.revisionId),
    current.questions.map((question) => question.revisionId),
  )
})

test('現在の250問相当の分布で複数週を連続生成しても前週重複を発生させない', () => {
  const candidates = loadCandidates()
  const weekKeys = ['2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24']
  let previousQuestionIds: Set<number> | undefined

  for (const weekKey of weekKeys) {
    const result = sampleConfirmationTestQuestions({
      activeCategories: CONFIRMATION_TEST_CATEGORIES,
      candidates,
      weekKey,
      previousQuestionIds,
    })
    if (previousQuestionIds) {
      assert.equal(
        result.questions.filter((question) => previousQuestionIds?.has(question.questionId)).length,
        0,
      )
    }
    previousQuestionIds = new Set(result.questions.map((question) => question.questionId))
  }
})

test('配分を維持できる範囲では前週問題を再利用しない', () => {
  const candidates: SamplingCandidate[] = Array.from({ length: 100 }, (_, index) => ({
    questionId: index + 1,
    revisionId: `revision-${index + 1}`,
    category: CONFIRMATION_TEST_CATEGORIES[index % CONFIRMATION_TEST_CATEGORIES.length],
    questionType: CONFIRMATION_TEST_QUESTION_TYPES[index % CONFIRMATION_TEST_QUESTION_TYPES.length],
  }))
  const previous = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-03',
  })
  const current = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-10',
    previousQuestionIds: new Set(previous.questions.map((question) => question.questionId)),
  })

  assert.equal(
    current.questions.filter((question) =>
      previous.questions.some(
        (previousQuestion) => previousQuestion.questionId === question.questionId,
      ),
    ).length,
    0,
  )
})

test('母数が50問なら必要な場合だけ前週問題を再利用して50問を維持する', () => {
  const candidates = loadCandidates()
    .slice(0, 50)
    .map((candidate, index) => ({
      ...candidate,
      category: CONFIRMATION_TEST_CATEGORIES[index % CONFIRMATION_TEST_CATEGORIES.length],
      questionType:
        CONFIRMATION_TEST_QUESTION_TYPES[index % CONFIRMATION_TEST_QUESTION_TYPES.length],
    }))
  const result = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-10',
    previousQuestionIds: new Set(candidates.map((candidate) => candidate.questionId)),
  })
  assert.equal(result.questions.length, 50)
})

test('非前週問題がcategory/type目標に5問不足する場合は前週から必要最小の5問だけ再利用する', () => {
  const candidates: SamplingCandidate[] = CONFIRMATION_TEST_CATEGORIES.flatMap(
    (category, categoryIndex) =>
      Array.from({ length: 12 }, (_, questionIndex) => {
        const questionId = categoryIndex * 12 + questionIndex + 1
        return {
          questionId,
          revisionId: `revision-${questionId}`,
          category,
          questionType: CONFIRMATION_TEST_QUESTION_TYPES[categoryIndex],
        }
      }),
  )
  const previousQuestionIds = new Set(candidates.slice(0, 7).map((candidate) => candidate.questionId))
  const result = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-10',
    previousQuestionIds,
  })

  assert.equal(
    result.questions.filter((question) => previousQuestionIds.has(question.questionId)).length,
    5,
  )
  assert.deepEqual(
    countBy(result.questions.map((question) => question.category)),
    result.categoryTargets,
  )
  assert.deepEqual(
    countBy(result.questions.map((question) => question.questionType)),
    result.questionTypeTargets,
  )
})

test('適格問題が50問未満なら不完全な週を作らない', () => {
  assert.throws(() =>
    sampleConfirmationTestQuestions({
      activeCategories: CONFIRMATION_TEST_CATEGORIES,
      candidates: loadCandidates().slice(0, 49),
      weekKey: '2026-08-10',
    }),
  )
})

test('各1カテゴリがinactiveでもactive4カテゴリだけを比例配分して決定的に50問生成する', () => {
  const candidates = loadCandidates()

  for (const inactiveCategory of CONFIRMATION_TEST_CATEGORIES) {
    const activeCategories = CONFIRMATION_TEST_CATEGORIES.filter(
      (category) => category !== inactiveCategory,
    )
    const activeCandidates = candidates.filter((candidate) =>
      activeCategories.includes(candidate.category),
    )
    const first = sampleConfirmationTestQuestions({
      activeCategories,
      candidates,
      weekKey: '2026-08-10',
    })
    const second = sampleConfirmationTestQuestions({
      activeCategories,
      candidates: [...candidates].reverse(),
      weekKey: '2026-08-10',
    })
    const selectedCategoryCounts = countBy(
      first.questions.map((question) => question.category),
    )

    assert.equal(first.questions.length, CONFIRMATION_TEST_QUESTION_COUNT)
    assert.equal(new Set(first.questions.map((question) => question.questionId)).size, 50)
    assert.equal(first.questions.some((question) => question.category === inactiveCategory), false)
    assert.equal(first.categoryTargets[inactiveCategory], 0)
    assert.deepEqual(
      first.categoryTargets,
      calculateExpectedCategoryTargets(activeCandidates, activeCategories),
    )
    assert.deepEqual(
      first.questionTypeTargets,
      calculateExpectedQuestionTypeTargets(activeCandidates),
    )
    for (const activeCategory of activeCategories) {
      assert.ok((selectedCategoryCounts[activeCategory] ?? 0) > 0)
      assert.equal(selectedCategoryCounts[activeCategory], first.categoryTargets[activeCategory])
    }
    assert.deepEqual(
      countBy(first.questions.map((question) => question.questionType)),
      first.questionTypeTargets,
    )
    assert.deepEqual(
      second.questions.map((question) => question.revisionId),
      first.questions.map((question) => question.revisionId),
    )
  }
})

test('複数カテゴリがinactiveでもactive側に50問以上あればactiveカテゴリだけで生成する', () => {
  const candidates = loadCandidates()
  const activeCategories = CONFIRMATION_TEST_CATEGORIES.slice(0, 3)
  const activeCandidates = candidates.filter((candidate) =>
    activeCategories.includes(candidate.category),
  )
  const result = sampleConfirmationTestQuestions({
    activeCategories,
    candidates,
    weekKey: '2026-08-10',
  })

  assert.equal(result.questions.length, 50)
  assert.ok(result.questions.every((question) => activeCategories.includes(question.category)))
  assert.deepEqual(
    result.categoryTargets,
    calculateExpectedCategoryTargets(activeCandidates, activeCategories),
  )
  assert.deepEqual(
    result.questionTypeTargets,
    calculateExpectedQuestionTypeTargets(activeCandidates),
  )
})

test('activeカテゴリが0件、active候補49件、activeカテゴリの適格問題0件を拒否する', () => {
  const candidates = loadCandidates()

  assert.throws(() =>
    sampleConfirmationTestQuestions({ activeCategories: [], candidates, weekKey: '2026-08-10' }),
  )
  assert.throws(() =>
    sampleConfirmationTestQuestions({
      activeCategories: CONFIRMATION_TEST_CATEGORIES,
      candidates: candidates.slice(0, 49),
      weekKey: '2026-08-10',
    }),
  )
  assert.throws(() =>
    sampleConfirmationTestQuestions({
      activeCategories: CONFIRMATION_TEST_CATEGORIES,
      candidates: candidates.filter((candidate) => candidate.category !== 'troubleshooting'),
      weekKey: '2026-08-10',
    }),
  )
})

test('activeカテゴリ構成が変わっても非前週問題だけで成立する場合は前週重複0問を維持する', () => {
  const candidates = loadCandidates()
  const previous = sampleConfirmationTestQuestions({
    activeCategories: CONFIRMATION_TEST_CATEGORIES,
    candidates,
    weekKey: '2026-08-03',
  })
  const activeCategories = CONFIRMATION_TEST_CATEGORIES.filter(
    (category) => category !== 'troubleshooting',
  )
  const previousQuestionIds = new Set(
    previous.questions.map((question) => question.questionId),
  )
  const current = sampleConfirmationTestQuestions({
    activeCategories,
    candidates,
    previousQuestionIds,
    weekKey: '2026-08-10',
  })

  assert.equal(
    current.questions.filter((question) => previousQuestionIds.has(question.questionId)).length,
    0,
  )
})
