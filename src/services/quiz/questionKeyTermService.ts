import type { KeyTerm } from '@/types/question'

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** IndexedDBやAPIを型だけで信用せず、教材として表示可能な用語だけを受け入れる。 */
export const parseQuestionKeyTerms = (value: unknown): KeyTerm[] | null => {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) {
    return null
  }

  const terms = new Set<string>()
  const parsedKeyTerms: KeyTerm[] = []

  for (const entry of value) {
    if (
      !isRecord(entry) ||
      typeof entry.term !== 'string' ||
      !entry.term.trim() ||
      typeof entry.description !== 'string' ||
      !entry.description.trim() ||
      (entry.reading !== undefined &&
        (typeof entry.reading !== 'string' || !entry.reading.trim())) ||
      (typeof entry.reading === 'string' && /[()（）]/u.test(entry.reading))
    ) {
      return null
    }

    const normalizedTerm = entry.term.trim()

    if (terms.has(normalizedTerm)) {
      return null
    }

    terms.add(normalizedTerm)
    parsedKeyTerms.push({
      term: entry.term,
      ...(typeof entry.reading === 'string' ? { reading: entry.reading } : {}),
      description: entry.description,
    })
  }

  return parsedKeyTerms
}

export function assertValidQuestionKeyTerms(
  value: unknown,
  questionId: number,
): asserts value is KeyTerm[] {
  if (parseQuestionKeyTerms(value) === null) {
    throw new Error(`問題ID ${String(questionId)} のkeyTermsが不正です。`)
  }
}

/** 括弧をデータへ持たせず、全画面で半角括弧の表記を統一する。 */
export const formatKeyTermLabel = (keyTerm: KeyTerm): string => {
  return keyTerm.reading ? `${keyTerm.term} (${keyTerm.reading})` : keyTerm.term
}
