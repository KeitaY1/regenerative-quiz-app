export type SourceKeyTerm = {
  term: string
  reading?: string
  description: string
}

type KeyTermValidationContext = {
  sourcePath: string
  category: string
  questionId: number
}

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const createErrorPrefix = ({
  sourcePath,
  category,
  questionId,
}: KeyTermValidationContext): string => {
  return `${sourcePath}: category ${category}, 問題ID ${String(questionId)}`
}

/**
 * 教材データの誤りをDBへ取り込む前に止めるため、文字列への暗黙変換は行わない。
 */
export const validateSourceKeyTerms = (
  value: unknown,
  context: KeyTermValidationContext,
): SourceKeyTerm[] => {
  const errorPrefix = createErrorPrefix(context)

  if (!Array.isArray(value) || value.length < 1 || value.length > 3) {
    throw new Error(`${errorPrefix} のkeyTermsは1～3件の配列で指定してください。`)
  }

  const terms = new Set<string>()

  return value.map((entry, index) => {
    const itemPrefix = `${errorPrefix} のkeyTerms[${String(index)}]`

    if (!isRecord(entry)) {
      throw new Error(`${itemPrefix} はオブジェクトで指定してください。`)
    }

    if (typeof entry.term !== 'string' || !entry.term.trim()) {
      throw new Error(`${itemPrefix}.termは空でない文字列で指定してください。`)
    }

    if (typeof entry.description !== 'string' || !entry.description.trim()) {
      throw new Error(`${itemPrefix}.descriptionは空でない文字列で指定してください。`)
    }

    if (
      entry.reading !== undefined &&
      (typeof entry.reading !== 'string' || !entry.reading.trim())
    ) {
      throw new Error(`${itemPrefix}.readingは省略するか、空でない文字列で指定してください。`)
    }

    if (typeof entry.reading === 'string' && /[()（）]/u.test(entry.reading)) {
      throw new Error(`${itemPrefix}.readingに括弧を含めないでください。`)
    }

    const normalizedTerm = entry.term.trim()

    if (terms.has(normalizedTerm)) {
      throw new Error(`${errorPrefix} のkeyTermsに同じterm「${normalizedTerm}」が重複しています。`)
    }

    terms.add(normalizedTerm)

    return {
      term: entry.term,
      ...(typeof entry.reading === 'string' ? { reading: entry.reading } : {}),
      description: entry.description,
    }
  })
}
