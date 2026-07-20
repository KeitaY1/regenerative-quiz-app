import type { Prisma } from '../../../generated/prisma/client'
import { isNonEmptyString, isPositiveInt32, isRecord } from './validation'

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

const QUESTION_THEMES: QuestionSnapshot['theme'][] = [
  'basic',
  'stem_cell',
  'ips',
  'immune',
  'cell_culture',
]
const DIFFICULTIES: QuestionSnapshot['difficulty'][] = ['beginner', 'intermediate', 'advanced']

const isStringRecord = (value: unknown): value is Record<string, string> => {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string')
}

const isQuestionSnapshot = (value: unknown): value is QuestionSnapshot => {
  if (!isRecord(value)) {
    return false
  }

  const choices = value.choices
  const answerIndex = value.answerIndex

  return (
    isPositiveInt32(value.id) &&
    (value.revisionId === undefined || isNonEmptyString(value.revisionId)) &&
    QUESTION_THEMES.some((theme) => theme === value.theme) &&
    DIFFICULTIES.some((difficulty) => difficulty === value.difficulty) &&
    isNonEmptyString(value.question) &&
    Array.isArray(choices) &&
    choices.length > 0 &&
    choices.every(isNonEmptyString) &&
    typeof answerIndex === 'number' &&
    Number.isInteger(answerIndex) &&
    answerIndex >= 0 &&
    answerIndex < choices.length &&
    isNonEmptyString(value.explanation) &&
    (value.wrongChoiceExplanation === undefined || isStringRecord(value.wrongChoiceExplanation))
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
