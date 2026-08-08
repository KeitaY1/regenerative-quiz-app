import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { CHOICE_LABELS } from '../src/constants/quiz'
import {
  createDisplayChoices,
  createDisplayWrongChoiceExplanations,
  resolveDisplayChoice,
} from '../src/services/quiz/choiceOrderService'
import { parseInProgressQuizSnapshot } from '../src/services/quiz/inProgressQuizRepository'
import { IN_PROGRESS_QUIZ_VERSION } from '../src/types/inProgressQuiz'
import { CHOICE_ORDER_VERSION } from '../src/types/quiz'

const choices = ['元A', '元B', '元C', '元D'] as const

const createChoicesForAttempt = (attemptId: string) => {
  return createDisplayChoices({
    attemptId,
    questionIdentity: '101:11111111-1111-4111-8111-111111111111',
    choices,
    choiceOrderVersion: CHOICE_ORDER_VERSION,
  })
}

test('4選択肢を欠落・重複なく並べ替え、元indexを保持する', () => {
  const displayed = createChoicesForAttempt('session-permutation')

  assert.equal(displayed.length, 4)
  assert.deepEqual(
    displayed.map((choice) => choice.originalIndex).sort((left, right) => left - right),
    [0, 1, 2, 3],
  )
  assert.deepEqual(displayed.map((choice) => choice.text).sort(), [...choices].sort())
  assert.deepEqual(choices, ['元A', '元B', '元C', '元D'])
})

test('同じattemptと問題では常に同じ順番になる', () => {
  assert.deepEqual(createChoicesForAttempt('session-same'), createChoicesForAttempt('session-same'))
})

test('異なるattemptでは異なる順番が生成され得る', () => {
  const orders = new Set(
    Array.from({ length: 32 }, (_, index) => {
      return createChoicesForAttempt(`session-${index}`)
        .map((choice) => choice.originalIndex)
        .join('')
    }),
  )

  assert.ok(orders.size > 1)
})

test('どの表示位置から選んでも元answerIndexで正しく採点できる', () => {
  const answerIndex = 2
  const displayed = createChoicesForAttempt('session-correctness')

  displayed.forEach((choice, displayIndex) => {
    assert.equal(
      choice.originalIndex === answerIndex,
      displayIndex === resolveDisplayChoice(displayed, answerIndex)?.displayIndex,
    )
  })

  assert.equal(displayed.filter((choice) => choice.originalIndex === answerIndex).length, 1)
})

test('誤答解説は元ラベルから取得し、表示ラベルだけを現在順へ合わせる', () => {
  const answerIndex = 2
  const displayed = createChoicesForAttempt('session-explanations')
  const explanations = {
    A: '元Aの説明',
    B: '元Bの説明',
    D: '元Dの説明',
  }
  const items = createDisplayWrongChoiceExplanations(displayed, answerIndex, explanations)

  assert.equal(items.length, 3)

  for (const item of items) {
    const displayIndex = displayed.findIndex(
      (choice) => choice.originalIndex === item.originalIndex,
    )
    const originalLabel = CHOICE_LABELS[item.originalIndex]

    assert.equal(item.label, CHOICE_LABELS[displayIndex])
    assert.equal(
      item.text,
      originalLabel ? explanations[originalLabel as keyof typeof explanations] : undefined,
    )
    assert.notEqual(item.originalIndex, answerIndex)
  }
})

test('途中保存を検証・復元しても順番と元indexの選択状態を再現する', () => {
  const question = {
    id: 101,
    sourceId: 1,
    revisionId: '11111111-1111-4111-8111-111111111111',
    category: 'cell_basics',
    questionType: 'term_identification',
    question: 'テスト問題',
    choices: [...choices],
    answerIndex: 2,
    explanation: 'テスト解説',
    wrongChoiceExplanation: {
      A: '元Aの説明',
      B: '元Bの説明',
      D: '元Dの説明',
    },
    keyTerms: [{ term: 'テスト用語', description: 'テスト説明' }],
  }
  const snapshot = {
    version: IN_PROGRESS_QUIZ_VERSION,
    userId: '22222222-2222-4222-8222-222222222222',
    savedAt: '2026-08-08T00:00:00.000Z',
    screen: 'question',
    session: {
      id: 'session-restore',
      mode: 'normal',
      choiceOrderVersion: CHOICE_ORDER_VERSION,
      startedAt: '2026-08-08T00:00:00.000Z',
      config: { category: 'all', questionCount: 1 },
      questions: [question],
      answers: [],
      currentIndex: 0,
      selectedAnswerIndex: 2,
    },
  }
  const beforeReload = createDisplayChoices({
    attemptId: snapshot.session.id,
    questionIdentity: `${question.id}:${question.revisionId}`,
    choices: question.choices,
    choiceOrderVersion: snapshot.session.choiceOrderVersion,
  })
  const restored = parseInProgressQuizSnapshot(snapshot)

  assert.ok(restored)

  const restoredQuestion = restored.session.questions[0]
  const afterReload = createDisplayChoices({
    attemptId: restored.session.id,
    questionIdentity: `${restoredQuestion.id}:${restoredQuestion.revisionId}`,
    choices: restoredQuestion.choices,
    choiceOrderVersion: restored.session.choiceOrderVersion,
  })

  assert.deepEqual(afterReload, beforeReload)
  assert.equal(restored.session.selectedAnswerIndex, 2)
  assert.ok(resolveDisplayChoice(afterReload, restored.session.selectedAnswerIndex ?? -1))

  const explanationSnapshot = {
    ...snapshot,
    screen: 'explanation',
    session: {
      ...snapshot.session,
      answers: [
        {
          questionId: question.id,
          selectedAnswerIndex: 2,
          answerIndex: question.answerIndex,
          isCorrect: true,
          answeredAt: '2026-08-08T00:01:00.000Z',
        },
      ],
    },
  }
  const restoredExplanation = parseInProgressQuizSnapshot(explanationSnapshot)

  assert.ok(restoredExplanation)
  assert.equal(restoredExplanation.screen, 'explanation')
  assert.deepEqual(restoredExplanation.session.answers[0]?.selectedAnswerIndex, 2)

  const { choiceOrderVersion: _legacyVersion, ...legacySession } = snapshot.session
  const restoredLegacySnapshot = parseInProgressQuizSnapshot({
    ...snapshot,
    session: legacySession,
  })

  assert.ok(restoredLegacySnapshot)
  assert.equal(restoredLegacySnapshot.session.choiceOrderVersion, undefined)
  assert.deepEqual(
    createDisplayChoices({
      attemptId: restoredLegacySnapshot.session.id,
      questionIdentity: `${question.id}:${question.revisionId}`,
      choices: question.choices,
      choiceOrderVersion: restoredLegacySnapshot.session.choiceOrderVersion,
    }),
    choices.map((text, originalIndex) => ({ text, originalIndex })),
  )
})

type RawQuestion = {
  category: string
  id: number
  choices: string[]
  answerIndex: number
}

test('実問題の表示上の正解位置がA/B/C/Dへ大きく偏らない', () => {
  const questionsDirectory = join(process.cwd(), 'public/data/questions')
  const questions = readdirSync(questionsDirectory)
    .filter((fileName) => fileName.endsWith('.json'))
    .flatMap((fileName) => {
      return JSON.parse(readFileSync(join(questionsDirectory, fileName), 'utf8')) as RawQuestion[]
    })

  assert.ok(questions.length > 0)

  const counts = [0, 0, 0, 0]
  const attemptCount = 500

  for (let attemptIndex = 0; attemptIndex < attemptCount; attemptIndex += 1) {
    for (const question of questions) {
      const displayed = createDisplayChoices({
        attemptId: `distribution-session-${attemptIndex}`,
        questionIdentity: `${question.category}:${question.id}`,
        choices: question.choices,
        choiceOrderVersion: CHOICE_ORDER_VERSION,
      })
      const correctDisplayChoice = resolveDisplayChoice(displayed, question.answerIndex)

      assert.ok(correctDisplayChoice)
      counts[correctDisplayChoice.displayIndex] += 1
    }
  }

  const total = questions.length * attemptCount
  const ratios = counts.map((count) => count / total)

  for (const ratio of ratios) {
    assert.ok(ratio >= 0.24 && ratio <= 0.26, `正解位置の割合が許容範囲外です: ${ratios}`)
  }
})
