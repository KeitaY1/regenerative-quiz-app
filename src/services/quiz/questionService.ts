/*
 * Repositoryから得た問題の実行時検証と、クイズ開始時の絞り込み・抽選を担うService。
 * API・IndexedDBの由来にかかわらず、同じ検証を通ったQuestionだけをStoreへ返す。
 */
import { QUESTION_CATEGORIES } from '@/constants/quiz'
import { assertValidQuestionKeyTerms } from '@/services/quiz/questionKeyTermService'
import { questionRepository } from '@/services/quiz/questionRepository'
import type { Question, QuestionCategory, QuestionType } from '@/types/question'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const QUESTION_TYPES: readonly QuestionType[] = [
  'term_identification',
  'definition_selection',
  'reason_understanding',
  'condition_judgment',
  'result_prediction',
]

/** APIやIndexedDBから復元した問題が、クイズで扱える基本構造か確認する。 */
const validateQuestion = (question: Question): void => {
  const externalQuestion = question as unknown as Record<string, unknown>

  if (!Number.isSafeInteger(question.id) || question.id <= 0) {
    throw new Error('問題IDが不正です。')
  }

  // DB主キーとは別に、JSONとSVGを対応付けるカテゴリ内IDも外部入力として検証する。
  if (!Number.isSafeInteger(question.sourceId) || question.sourceId <= 0) {
    throw new Error(`問題ID ${question.id} のsource IDが不正です。`)
  }

  if (typeof question.revisionId !== 'string' || !UUID_PATTERN.test(question.revisionId)) {
    throw new Error(`問題ID ${question.id} のrevision IDが不正です。`)
  }

  // 旧キャッシュを新形式と誤認しないよう、廃止済みフィールドは存在自体を拒否する。
  if (
    Object.prototype.hasOwnProperty.call(externalQuestion, 'theme') ||
    Object.prototype.hasOwnProperty.call(externalQuestion, 'difficulty')
  ) {
    throw new Error(`問題ID ${question.id} は旧形式のため利用できません。`)
  }

  if (!QUESTION_CATEGORIES.includes(question.category)) {
    throw new Error(`問題ID ${question.id} のカテゴリが不正です。`)
  }

  if (!QUESTION_TYPES.includes(question.questionType)) {
    throw new Error(`問題ID ${question.id} の問題形式が不正です。`)
  }

  if (!Array.isArray(question.choices) || question.choices.length !== 4) {
    throw new Error(`問題ID ${question.id} の選択肢数が不正です。`)
  }

  if (!question.choices.every((choice) => typeof choice === 'string' && choice.trim())) {
    throw new Error(`問題ID ${question.id} の選択肢が不正です。`)
  }

  if (typeof question.question !== 'string' || !question.question.trim()) {
    throw new Error(`問題ID ${question.id} の問題文が不正です。`)
  }

  if (typeof question.explanation !== 'string' || !question.explanation.trim()) {
    throw new Error(`問題ID ${question.id} の解説が不正です。`)
  }

  assertValidQuestionKeyTerms(question.keyTerms, question.id)

  if (question.answerIndex < 0 || question.answerIndex >= question.choices.length) {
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
  category: QuestionCategory | 'all',
): Question[] => {
  return questions.filter((question) => category === 'all' || question.category === category)
}

// 抽選は絞り込み後に行い、同じ条件の候補から指定件数だけを返す。
export const pickQuestions = (questions: Question[], count: number): Question[] => {
  return shuffle(questions).slice(0, count)
}
