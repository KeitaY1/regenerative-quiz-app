/* 完了したQuizSessionから、結果画面と履歴保存で共有する集計値を生成する。 */
import { getDifficultyFilterLabel } from '@/constants/quiz'
import type { QuizSession, QuizSummary } from '@/types/quiz'
import { calculateRate } from '@/utils/number'

export const createQuizSummary = (session: QuizSession): QuizSummary => {
  const total = session.questions.length
  const correct = session.answers.filter((answer) => answer.isCorrect).length
  const incorrect = total - correct
  // 通常はcompleteQuizが設定した日時を使い、未設定データだけ現在時刻で補完する。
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
