/*
 * Repositoryから得た問題の実行時検証と、クイズ開始時の絞り込み・抽選を担うService。
 * API・IndexedDBの由来にかかわらず、同じ検証を通ったQuestionだけをStoreへ返す。
 */
import { QUESTION_THEMES } from '@/data/questionFiles'
import { questionRepository } from '@/services/quiz/questionRepository'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import type { DifficultyFilter } from '@/types/quiz'

// 難易度UIの「中級・上級」を、Question側の2値へ展開して判定する。
const isDifficultyIncluded = (
  questionDifficulty: Difficulty,
  filter: DifficultyFilter,
): boolean => {
  if (filter === 'all') {
    return true
  }

  if (filter === 'beginner') {
    return questionDifficulty === 'beginner'
  }

  return (
    questionDifficulty === 'intermediate' || questionDifficulty === 'advanced'
  )
}

/** APIやIndexedDBから復元した問題が、クイズで扱える基本構造か確認する。 */
const validateQuestion = (question: Question): void => {
  if (!Number.isInteger(question.id)) {
    throw new Error('問題IDが不正です。')
  }

  if (!QUESTION_THEMES.includes(question.theme)) {
    throw new Error(`問題ID ${question.id} のテーマが不正です。`)
  }

  if (!['beginner', 'intermediate', 'advanced'].includes(question.difficulty)) {
    throw new Error(`問題ID ${question.id} の難易度が不正です。`)
  }

  if (!Array.isArray(question.choices) || question.choices.length !== 4) {
    throw new Error(`問題ID ${question.id} の選択肢数が不正です。`)
  }

  if (
    question.answerIndex < 0 ||
    question.answerIndex >= question.choices.length
  ) {
    throw new Error(`問題ID ${question.id} の正解番号が不正です。`)
  }
}

// 元配列とStoreの問題順を変更しないFisher–Yates shuffle。
const shuffle = <T>(items: T[]): T[] => {
  const copied = [...items]

  for (let index = copied.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1))

    ;[copied[index], copied[randomIndex]] = [copied[randomIndex], copied[index]]
  }

  return copied
}

export const loadAllQuestions = async (isAuthenticated: boolean): Promise<Question[]> => {
  const questions = await questionRepository.loadAll(isAuthenticated)

  // キャッシュ利用時もサーバー取得時も、Storeへ渡す前に全件を検証する。
  questions.forEach(validateQuestion)

  return questions
}

export const filterQuestions = (
  questions: Question[],
  theme: QuizTheme | 'all',
  difficulty: DifficultyFilter,
): Question[] => {
  return questions.filter((question) => {
    const matchesTheme = theme === 'all' || question.theme === theme

    const matchesDifficulty = isDifficultyIncluded(
      question.difficulty,
      difficulty,
    )

    return matchesTheme && matchesDifficulty
  })
}

// 抽選は絞り込み後に行い、同じ条件の候補から指定件数だけを返す。
export const pickQuestions = (
  questions: Question[],
  count: number,
): Question[] => {
  return shuffle(questions).slice(0, count)
}
