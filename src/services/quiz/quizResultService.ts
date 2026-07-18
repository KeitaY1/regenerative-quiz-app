import { getDifficultyFilterLabel } from '@/constants/quiz'
import type { QuizSession, QuizSummary } from '@/types/quiz'
import { calculateRate } from '@/utils/number'

export const createQuizSummary = (session: QuizSession): QuizSummary => {
  const total = session.questions.length
  const correct = session.answers.filter((answer) => answer.isCorrect).length
  const incorrect = total - correct
  const completedAt = session.completedAt ?? new Date().toISOString()

  return {
    sessionId: session.id,
    mode: session.mode,
    startedAt: session.startedAt,
    completedAt,
    total,
    correct,
    incorrect,
    correctRate: calculateRate(correct, total),
    themes: [...new Set(session.questions.map((question) => question.theme))],
    difficultyLabel: getDifficultyFilterLabel(session.config.difficulty),
    answers: session.answers,
  }
}
