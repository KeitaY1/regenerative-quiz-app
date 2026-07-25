/*
 * 問題IDと静的図解の対応表を取得し、表示層が利用できる項目だけを返すRepository。
 * 図解は補助教材のため、取得・検証の失敗を問題表示の失敗へ波及させない。
 */
import type { QuestionDiagram, QuestionDiagramMap } from '@/types/questionDiagram'

const QUESTION_DIAGRAMS_PATH = '/data/diagrams/question-diagrams.json'
const QUESTION_ID_PATTERN = /^[1-9]\d*$/
const DIAGRAM_IMAGE_PATH_PATTERN = /^\/images\/diagrams\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.svg$/

let questionDiagramMapPromise: Promise<QuestionDiagramMap> | null = null

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isPositiveIntegerKey = (key: string): boolean => {
  if (!QUESTION_ID_PATTERN.test(key)) {
    return false
  }

  const questionId = Number(key)

  return Number.isSafeInteger(questionId) && questionId > 0
}

const parseQuestionDiagram = (value: unknown): QuestionDiagram | null => {
  if (!isRecord(value)) {
    return null
  }

  const { imagePath, alt } = value

  if (
    typeof imagePath !== 'string' ||
    !imagePath.trim() ||
    !DIAGRAM_IMAGE_PATH_PATTERN.test(imagePath)
  ) {
    return null
  }

  if (typeof alt !== 'string' || !alt.trim()) {
    return null
  }

  return {
    imagePath,
    alt: alt.trim(),
  }
}

const parseQuestionDiagramMap = (value: unknown): QuestionDiagramMap => {
  if (!isRecord(value)) {
    if (import.meta.env.DEV) {
      console.warn('[questionDiagramRepository] 図解データの最上位がオブジェクトではありません。')
    }

    return {}
  }

  const questionDiagrams: QuestionDiagramMap = {}

  Object.entries(value).forEach(([questionId, diagramValue]) => {
    const diagram = parseQuestionDiagram(diagramValue)

    if (!isPositiveIntegerKey(questionId) || !diagram) {
      if (import.meta.env.DEV) {
        console.warn(
          `[questionDiagramRepository] 問題ID「${questionId}」の図解データを無視しました。`,
        )
      }

      return
    }

    questionDiagrams[questionId] = diagram
  })

  return questionDiagrams
}

const fetchQuestionDiagramMap = async (): Promise<QuestionDiagramMap> => {
  try {
    const response = await fetch(QUESTION_DIAGRAMS_PATH)

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const responseBody: unknown = await response.json()

    return parseQuestionDiagramMap(responseBody)
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn(
        '[questionDiagramRepository] 図解データを取得できないため、図解なしで続行します。',
        error,
      )
    }

    return {}
  }
}

export const questionDiagramRepository = {
  loadAll(): Promise<QuestionDiagramMap> {
    // 同じ静的JSONを問題切り替えのたびに取得しないよう、失敗時を含めPromiseを共有する。
    questionDiagramMapPromise ??= fetchQuestionDiagramMap()

    return questionDiagramMapPromise
  },
}
