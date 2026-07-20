import type { Difficulty, Question, QuizTheme } from '@/types/question'
import type { DifficultyFilter, QuizMode, QuizSession } from '@/types/quiz'
import type { History } from '@/types/history'
import type { BookmarkItem } from '@/types/bookmark'

export type SaveHistoryRequest = {
  sessionId: string
  mode: QuizMode
  startedAt: string
  completedAt: string
  config: {
    theme: QuizTheme | 'all'
    difficulty: DifficultyFilter
    questionCount: number
  }
  answers: Array<{
    questionId: number
    revisionId?: string
    selectedAnswerIndex: number
    answeredAt: string
    order: number
  }>
}

export type QuestionCatalog = {
  version: string
  updatedAt: string | null
}

export type PersistedQuestion = Question & {
  revisionId: string
  theme: QuizTheme
  difficulty: Difficulty
}

export type HistoryResponse = History

export type BookmarkResponse = BookmarkItem

const QUIZ_THEMES: readonly QuizTheme[] = ['basic', 'stem_cell', 'ips', 'immune', 'cell_culture']

const DIFFICULTIES: readonly Difficulty[] = ['beginner', 'intermediate', 'advanced']

/** 永続化境界から取得した値を、アプリケーション型へ安全に絞り込みます。 */
export const isPersistedQuestion = (value: unknown): value is PersistedQuestion => {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const question = value as Record<string, unknown>

  return (
    typeof question.id === 'number' &&
    Number.isInteger(question.id) &&
    typeof question.revisionId === 'string' &&
    QUIZ_THEMES.includes(question.theme as QuizTheme) &&
    DIFFICULTIES.includes(question.difficulty as Difficulty) &&
    typeof question.question === 'string' &&
    Array.isArray(question.choices) &&
    question.choices.length === 4 &&
    question.choices.every((choice) => typeof choice === 'string') &&
    typeof question.answerIndex === 'number' &&
    Number.isInteger(question.answerIndex) &&
    question.answerIndex >= 0 &&
    question.answerIndex < question.choices.length &&
    typeof question.explanation === 'string'
  )
}

export const createSaveHistoryRequest = (session: QuizSession): SaveHistoryRequest => {
  if (!session.completedAt) {
    throw new Error('完了していないクイズは保存できません。')
  }

  const questionMap = new Map(session.questions.map((question) => [question.id, question]))

  return {
    sessionId: session.id,
    mode: session.mode,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    config: {
      theme: session.config.theme,
      difficulty: session.config.difficulty,
      questionCount: session.questions.length,
    },
    answers: session.answers.map((answer, index) => {
      const question = questionMap.get(answer.questionId)

      return {
        questionId: answer.questionId,
        revisionId: question?.revisionId,
        selectedAnswerIndex: answer.selectedAnswerIndex,
        answeredAt: answer.answeredAt,
        order: index + 1,
      }
    }),
  }
}
