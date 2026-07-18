import { QUESTION_FILE_PATHS, QUESTION_THEMES } from '@/data/questionFiles'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import type { DifficultyFilter } from '@/types/quiz'

const isDifficultyIncluded = (
  questionDifficulty: Difficulty,
  filter: DifficultyFilter,
): boolean => {
  if (filter === 'all') return true
  if (filter === 'beginner') return questionDifficulty === 'beginner'
  return questionDifficulty === 'intermediate' || questionDifficulty === 'advanced'
}

const validateQuestion = (question: Question): void => {
  if (!Number.isInteger(question.id)) throw new Error('問題IDが不正です。')
  if (!QUESTION_THEMES.includes(question.theme))
    throw new Error(`問題ID ${question.id} のテーマが不正です。`)
  if (!['beginner', 'intermediate', 'advanced'].includes(question.difficulty)) {
    throw new Error(`問題ID ${question.id} の難易度が不正です。`)
  }
  if (!Array.isArray(question.choices) || question.choices.length !== 4) {
    throw new Error(`問題ID ${question.id} の選択肢数が不正です。`)
  }
  if (question.answerIndex < 0 || question.answerIndex >= question.choices.length) {
    throw new Error(`問題ID ${question.id} の正解番号が不正です。`)
  }
}

const shuffle = <T>(items: T[]): T[] => {
  const copied = [...items]
  for (let i = copied.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copied[i], copied[j]] = [copied[j], copied[i]]
  }
  return copied
}

const demoQuestions: Question[] = [
  {
    id: 9001,
    theme: 'basic',
    difficulty: 'intermediate',
    question: '再生医療において「細胞の品質管理」が重要視される理由として最も適切なものはどれか。',
    choices: [
      '細胞の増殖速度を速めるため',
      '安全性と有効性を確保し、治療効果を安定して届けるため',
      '細胞の遺伝子発現を必ず均一にするため',
      '細胞の保存期間を長くするため',
    ],
    answerIndex: 1,
    explanation:
      '細胞の品質管理は、細胞の同一性・純度・生存率・機能などを適切に評価、管理することで、患者への安全性と治療効果を担保するために重要です。',
    wrongChoiceExplanation: {
      A: '増殖速度は重要な観点ですが、品質管理の主目的ではありません。',
      C: '均一性の確認は一部の指標ですが、必ず均一にすること自体が目的ではありません。',
      D: '保存期間の向上も課題ですが、品質管理の中心は安全性と有効性の確保です。',
    },
  },
  {
    id: 9002,
    theme: 'cell_culture',
    difficulty: 'beginner',
    question: '細胞培養における継代の説明として最も適切なものはどれか。',
    choices: [
      '培地だけを交換する操作',
      '増えた細胞を分けて新しい容器で培養を続ける操作',
      '細胞を凍結する操作',
      '細胞の由来を調べる操作',
    ],
    answerIndex: 1,
    explanation:
      '継代は、増えた細胞を分けて新しい培養容器に移し、培養を続ける操作です。細胞密度を適切に保つために行います。',
    wrongChoiceExplanation: {
      A: '培地だけを新しくする操作は培地交換です。',
      C: '細胞を保存する操作は凍結保存です。',
      D: '細胞の由来確認は別の品質確認に関する内容です。',
    },
  },
]

export const loadQuestionsByTheme = async (theme: QuizTheme): Promise<Question[]> => {
  const response = await fetch(QUESTION_FILE_PATHS[theme])
  if (!response.ok) throw new Error(`${theme} の問題ファイルを読み込めませんでした。`)

  const questions = (await response.json()) as Question[]
  questions.forEach(validateQuestion)
  return questions
}

export const loadAllQuestions = async (): Promise<Question[]> => {
  try {
    const questionGroups = await Promise.all(
      QUESTION_THEMES.map((theme) => loadQuestionsByTheme(theme)),
    )
    return questionGroups.flat()
  } catch (error) {
    console.warn(
      '[questionService] 問題JSONの読み込みに失敗したため、デモ問題を表示します。',
      error,
    )
    return demoQuestions
  }
}

export const filterQuestions = (
  questions: Question[],
  theme: QuizTheme | 'all',
  difficulty: DifficultyFilter,
): Question[] => {
  return questions.filter((question) => {
    const matchesTheme = theme === 'all' || question.theme === theme
    const matchesDifficulty = isDifficultyIncluded(question.difficulty, difficulty)
    return matchesTheme && matchesDifficulty
  })
}

export const pickQuestions = (questions: Question[], count: number): Question[] => {
  return shuffle(questions).slice(0, count)
}
