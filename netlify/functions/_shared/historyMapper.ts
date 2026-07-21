/*
 * Prismaの学習履歴モデルをクライアント公開用の履歴形式へ変換する。
 * DBのJSONスナップショットは実行時に検証し、不正な内容をQuestionとして公開しない。
 */
import type { Prisma } from '../../../generated/prisma/client'
import { isNonEmptyString, isPositiveInt32, isRecord } from './validation'

// 履歴取得では回答順もAPI仕様の一部となるため、常にorder昇順で読み込んだ型を使う。
export type QuizSessionWithAnswers = Prisma.QuizSessionGetPayload<{
  include: {
    answers: {
      orderBy: {
        order: 'asc'
      }
    }
  }
}>

// 回答時点の問題内容を再現するため、QuizAnswer.questionSnapshotへ保存する構造。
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

/** Prisma.JsonValueを、画面がQuestionとして安全に利用できる構造か検証する。 */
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

/** セッションと回答行を、日付・集計値・検証済みスナップショットを含む履歴へ変換する。 */
export const mapQuizSessionToHistory = (session: QuizSessionWithAnswers) => {
  const answers = session.answers.map((answer) => {
    // 旧履歴や破損したJSONではスナップショットだけを省略し、回答行自体は残す。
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

  // テーマは検証を通過した回答時点のスナップショットから重複なく復元する。
  const themes = [
    ...new Set(answers.flatMap((answer) => (answer.question ? [answer.question.theme] : []))),
  ]

  // 保存済み件数を基準にし、回答行の欠損があってもセッション集計との整合を保つ。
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
