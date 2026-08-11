import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CONFIRMATION_TEST_CATEGORIES,
  CONFIRMATION_TEST_QUESTION_COUNT,
  CONFIRMATION_TEST_SAMPLING_VERSION,
  type ConfirmationTestCategory,
} from '../netlify/functions/_shared/confirmationTestSampling'
import type { ConfirmationTestQuestionSnapshot } from '../netlify/functions/_shared/confirmationTestSnapshot'
import { FunctionError } from '../netlify/functions/_shared/functionError'
import {
  assertCompleteConfirmationTestWeek,
  isCompleteConfirmationTestWeek,
  keepAttemptsWithCompleteConfirmationTestWeek,
  type ConfirmationTestWeekValidationInput,
} from '../netlify/functions/_shared/confirmationTestWeekValidation'

const createUuid = (index: number): string => {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
}

const createSnapshot = (
  index: number,
  categories: readonly ConfirmationTestCategory[] = CONFIRMATION_TEST_CATEGORIES,
): ConfirmationTestQuestionSnapshot => ({
  id: index + 100,
  sourceId: index + 1,
  revisionId: createUuid(index + 1),
  revisionNumber: 1,
  category: categories[index % categories.length],
  questionType: 'term_identification',
  question: `確認テスト問題${String(index + 1)}`,
  choices: ['選択肢A', '選択肢B', '選択肢C', '選択肢D'],
  answerIndex: 0,
  explanation: '確認テスト用の解説です。',
  keyTerms: [{ term: `用語${String(index + 1)}`, description: '用語の説明です。' }],
  wrongChoiceExplanation: { B: '誤答解説です。' },
})

const createCompleteWeek = (options?: {
  samplingVersion?: number
  snapshotCategories?: readonly ConfirmationTestCategory[]
}): ConfirmationTestWeekValidationInput => {
  const snapshotCategories = options?.snapshotCategories ?? CONFIRMATION_TEST_CATEGORIES
  return {
    questionCount: CONFIRMATION_TEST_QUESTION_COUNT,
    samplingVersion: options?.samplingVersion ?? CONFIRMATION_TEST_SAMPLING_VERSION,
    questions: Array.from({ length: CONFIRMATION_TEST_QUESTION_COUNT }, (_, index) => {
      const snapshot = createSnapshot(index, snapshotCategories)
      return {
        order: index + 1,
        questionRevisionId: snapshot.revisionId,
        questionSnapshot: snapshot,
      }
    }),
  }
}

const replaceQuestion = (
  week: ConfirmationTestWeekValidationInput,
  index: number,
  values: Partial<ConfirmationTestWeekValidationInput['questions'][number]>,
): void => {
  week.questions = week.questions.map((question, questionIndex) =>
    questionIndex === index ? { ...question, ...values } : question,
  )
}

const replaceSnapshot = (
  week: ConfirmationTestWeekValidationInput,
  index: number,
  values: Record<string, unknown>,
): void => {
  const snapshot = week.questions[index].questionSnapshot as ConfirmationTestQuestionSnapshot
  replaceQuestion(week, index, { questionSnapshot: { ...snapshot, ...values } })
}

test('Sampling Version 1とVersion 2の正常な50 snapshotを完全とする', () => {
  assert.equal(isCompleteConfirmationTestWeek(createCompleteWeek({ samplingVersion: 1 })), true)
  assert.equal(isCompleteConfirmationTestWeek(createCompleteWeek({ samplingVersion: 2 })), true)
})

test('Sampling Version 3などの未知Versionを拒否する', () => {
  assert.equal(isCompleteConfirmationTestWeek(createCompleteWeek({ samplingVersion: 3 })), false)
})

test('result用の完全性assertは正常な50問を許可し、不完全な正式結果を拒否する', () => {
  assert.doesNotThrow(() => assertCompleteConfirmationTestWeek(createCompleteWeek()))

  const incompleteWeek = createCompleteWeek()
  incompleteWeek.questions = incompleteWeek.questions.slice(0, 49)
  assert.throws(
    () => assertCompleteConfirmationTestWeek(incompleteWeek),
    (error: unknown) =>
      error instanceof FunctionError && error.code === 'CONFIRMATION_TEST_UNAVAILABLE',
  )
})

test('history用の抽出は正常な50問だけを残し、不完全なsubmitted Weekを除外する', () => {
  const completeAttempt = { id: 'complete', confirmationTestWeek: createCompleteWeek() }
  const incompleteWeek = createCompleteWeek()
  incompleteWeek.questions = incompleteWeek.questions.slice(0, 49)
  const incompleteAttempt = { id: 'incomplete', confirmationTestWeek: incompleteWeek }

  assert.deepEqual(
    keepAttemptsWithCompleteConfirmationTestWeek([incompleteAttempt, completeAttempt]),
    [completeAttempt],
  )
})

test('49件と51件のsnapshotを拒否する', () => {
  const fortyNine = createCompleteWeek()
  fortyNine.questions = fortyNine.questions.slice(0, 49)
  assert.equal(isCompleteConfirmationTestWeek(fortyNine), false)

  const fiftyOne = createCompleteWeek()
  const extraSnapshot = createSnapshot(50, CONFIRMATION_TEST_CATEGORIES)
  fiftyOne.questions = [
    ...fiftyOne.questions,
    {
      order: 51,
      questionRevisionId: extraSnapshot.revisionId,
      questionSnapshot: extraSnapshot,
    },
  ]
  assert.equal(isCompleteConfirmationTestWeek(fiftyOne), false)
})

test('order欠番とorder重複を拒否する', () => {
  const missingOrder = createCompleteWeek()
  replaceQuestion(missingOrder, 49, { order: 51 })
  assert.equal(isCompleteConfirmationTestWeek(missingOrder), false)

  const duplicateOrder = createCompleteWeek()
  replaceQuestion(duplicateOrder, 49, { order: 49 })
  assert.equal(isCompleteConfirmationTestWeek(duplicateOrder), false)
})

test('Question重複・Revision重複・Revision ID不一致を拒否する', () => {
  const duplicateQuestion = createCompleteWeek()
  const firstSnapshot = duplicateQuestion.questions[0]
    .questionSnapshot as ConfirmationTestQuestionSnapshot
  replaceSnapshot(duplicateQuestion, 49, { id: firstSnapshot.id })
  assert.equal(isCompleteConfirmationTestWeek(duplicateQuestion), false)

  const duplicateRevision = createCompleteWeek()
  replaceQuestion(duplicateRevision, 49, {
    questionRevisionId: firstSnapshot.revisionId,
  })
  replaceSnapshot(duplicateRevision, 49, { revisionId: firstSnapshot.revisionId })
  assert.equal(isCompleteConfirmationTestWeek(duplicateRevision), false)

  const mismatchedRevision = createCompleteWeek()
  replaceQuestion(mismatchedRevision, 49, { questionRevisionId: createUuid(999) })
  assert.equal(isCompleteConfirmationTestWeek(mismatchedRevision), false)

  const invalidRevisionId = createCompleteWeek()
  replaceQuestion(invalidRevisionId, 49, { questionRevisionId: 'invalid-revision-id' })
  replaceSnapshot(invalidRevisionId, 49, { revisionId: 'invalid-revision-id' })
  assert.equal(isCompleteConfirmationTestWeek(invalidRevisionId), false)
})

test('choices 3件/5件とanswerIndex -1/4を拒否する', () => {
  for (const choices of [
    ['A', 'B', 'C'],
    ['A', 'B', 'C', 'D', 'E'],
  ]) {
    const week = createCompleteWeek()
    replaceSnapshot(week, 0, { choices })
    assert.equal(isCompleteConfirmationTestWeek(week), false)
  }

  for (const answerIndex of [-1, 4]) {
    const week = createCompleteWeek()
    replaceSnapshot(week, 0, { answerIndex })
    assert.equal(isCompleteConfirmationTestWeek(week), false)
  }
})

test('invalid questionType・keyTerms・wrongChoiceExplanationを拒否する', () => {
  const invalidQuestionType = createCompleteWeek()
  replaceSnapshot(invalidQuestionType, 0, { questionType: 'unknown_type' })
  assert.equal(isCompleteConfirmationTestWeek(invalidQuestionType), false)

  const invalidKeyTerms = createCompleteWeek()
  replaceSnapshot(invalidKeyTerms, 0, {
    keyTerms: [{ term: '用語', description: 123 }],
  })
  assert.equal(isCompleteConfirmationTestWeek(invalidKeyTerms), false)

  const invalidWrongChoiceExplanation = createCompleteWeek()
  replaceSnapshot(invalidWrongChoiceExplanation, 0, {
    wrongChoiceExplanation: { B: 123 },
  })
  assert.equal(isCompleteConfirmationTestWeek(invalidWrongChoiceExplanation), false)
})

test('不正ID・空文字・不正category・questionCount不一致を拒否する', () => {
  const invalidId = createCompleteWeek()
  replaceSnapshot(invalidId, 0, { id: 0 })
  assert.equal(isCompleteConfirmationTestWeek(invalidId), false)

  const emptyQuestion = createCompleteWeek()
  replaceSnapshot(emptyQuestion, 0, { question: '  ' })
  assert.equal(isCompleteConfirmationTestWeek(emptyQuestion), false)

  const invalidCategory = createCompleteWeek()
  replaceSnapshot(invalidCategory, 0, { category: 'inactive_unknown_category' })
  assert.equal(isCompleteConfirmationTestWeek(invalidCategory), false)

  const incorrectQuestionCount = createCompleteWeek()
  incorrectQuestionCount.questionCount = 49
  assert.equal(isCompleteConfirmationTestWeek(incorrectQuestionCount), false)
})

test('activeカテゴリの網羅を要求せず、既知の1カテゴリだけのVersion 2 Weekを許可する', () => {
  const week = createCompleteWeek({
    samplingVersion: 2,
    snapshotCategories: ['cell_basics'],
  })

  assert.equal(isCompleteConfirmationTestWeek(week), true)
})
