import type { Question } from '@/types/question'
import type { ChoiceOrderVersion, QuizAnswer, QuizMode, QuizStartConfig } from '@/types/quiz'

// 保存形式を変更した際に、旧形式を誤って現在のStoreへ復元しないための識別子。
export const IN_PROGRESS_QUIZ_VERSION = 4 as const

// 解説画面では確定済み回答も必要なため、問題位置とは別に表示段階を保持する。
export type QuizSessionScreen = 'question' | 'explanation'

// Pinia全体ではなく、同じ問題順・revision・回答状態の再現に必要な値だけを保存する。
export type InProgressQuizSnapshot = {
  version: typeof IN_PROGRESS_QUIZ_VERSION
  userId: string
  savedAt: string
  screen: QuizSessionScreen
  session: {
    id: string
    mode: QuizMode
    choiceOrderVersion?: ChoiceOrderVersion
    startedAt: string
    config: QuizStartConfig
    questions: Question[]
    answers: QuizAnswer[]
    currentIndex: number
    selectedAnswerIndex: number | null
  }
}
