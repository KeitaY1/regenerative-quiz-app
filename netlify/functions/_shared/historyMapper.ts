import type { Prisma } from '../../../generated/prisma/client'

export type QuizSessionWithAnswers = Prisma.QuizSessionGetPayload<{
  include: {
    answers: {
      orderBy: {
        order: 'asc'
      }
    }
  }
}>

type QuestionSnapshot = {
  id: number
  revisionId?: string
  theme: 'basic' | 'stem_cell' | 'ips' | 'immune' | 'cell_culture'
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  wrongChoiceExplanation?: Record<string, string>
}

const THEMES: readonly QuestionSnapshot['theme'][] = [
  'basic',
  'stem_cell',
  'ips',
  'immune',
  'cell_culture',
]

const DIFFICULTIES: readonly QuestionSnapshot['difficulty'][] = [
  'beginner',
  'intermediate',
  'advanced',
]

const isQuestionSnapshot = (value: unknown): value is QuestionSnapshot => {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const item = value as Record<string, unknown>

  return (
    typeof item.id === 'number' &&
    THEMES.includes(item.theme as QuestionSnapshot['theme']) &&
    DIFFICULTIES.includes(item.difficulty as QuestionSnapshot['difficulty']) &&
    typeof item.question === 'string' &&
    Array.isArray(item.choices) &&
    item.choices.length === 4 &&
    item.choices.every((choice) => typeof choice === 'string') &&
    typeof item.answerIndex === 'number' &&
    Number.isInteger(item.answerIndex) &&
    item.answerIndex >= 0 &&
    item.answerIndex < item.choices.length &&
    typeof item.explanation === 'string'
  )
}

export const mapQuizSessionToHistory = (session: QuizSessionWithAnswers) => {
  const answers = session.answers.map((answer) => {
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

  const themes = [
    ...new Set(answers.flatMap((answer) => (answer.question ? [answer.question.theme] : []))),
  ]

  const correctRate =
    session.questionCount === 0
      ? 0
      : Math.round((session.correctCount / session.questionCount) * 100)

  return {
    id: session.id,
    sessionId: session.id,
    mode: session.mode,
    completedAt: session.completedAt.toISOString(),
    themes,
    difficulty: session.difficultyFilter,
    questionCount: session.questionCount,
    correctCount: session.correctCount,
    correctRate,
    answers,
  }
}
