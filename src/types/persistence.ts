/* フロントエンドのセッションモデルと、Netlify Functionsの入出力モデルを接続する型・変換処理。 */
import type { Question, QuestionCategory } from '@/types/question'
import type { QuizMode, QuizSession } from '@/types/quiz'
import type { History } from '@/types/history'
import type { BookmarkItem } from '@/types/bookmark'

export type SaveHistoryRequest = {
  sessionId: string
  mode: QuizMode
  startedAt: string
  completedAt: string
  config: {
    category: QuestionCategory | 'all'
    questionCount: number
  }
  answers: Array<{
    questionId: number
    revisionId: string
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
  category: QuestionCategory
}

export type HistoryResponse = History

export type BookmarkResponse = BookmarkItem

/** 完了セッションを履歴保存APIの入力へ変換し、各回答へ表示時のrevision IDを対応付ける。 */
export const createSaveHistoryRequest = (
  session: QuizSession,
): SaveHistoryRequest => {
  if (!session.completedAt) {
    throw new Error('完了していないクイズは保存できません。')
  }

  // キーは問題ID、値は回答時にセッションへ固定されたQuestion。
  // 現在カタログを引き直さず、このQuestionのrevisionIdをサーバーへ渡す。
  const questionMap = new Map(
    session.questions.map((question) => [question.id, question]),
  )

  return {
    sessionId: session.id,
    mode: session.mode,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    config: {
      category: session.config.category,
      questionCount: session.questions.length,
    },
    answers: session.answers.map((answer, index) => {
      const question = questionMap.get(answer.questionId)

      if (!question) {
        throw new Error(`問題ID ${answer.questionId} のrevisionを確認できません。`)
      }

      return {
        questionId: answer.questionId,
        revisionId: question.revisionId,
        selectedAnswerIndex: answer.selectedAnswerIndex,
        answeredAt: answer.answeredAt,
        order: index + 1,
      }
    }),
  }
}
