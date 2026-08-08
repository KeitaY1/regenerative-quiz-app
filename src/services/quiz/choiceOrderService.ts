import { CHOICE_LABELS } from '@/constants/quiz'
import type { ChoiceLabel } from '@/types/common'
import { CHOICE_ORDER_VERSION, type ChoiceOrderVersion, type DisplayChoice } from '@/types/quiz'

export type CreateDisplayChoicesInput = {
  attemptId: string
  questionIdentity: string
  choices: readonly string[]
  choiceOrderVersion?: ChoiceOrderVersion
}

export type ResolvedDisplayChoice = {
  choice: DisplayChoice
  displayIndex: number
}

export type DisplayWrongChoiceExplanation = {
  label: ChoiceLabel
  originalIndex: number
  text: string
}

const createOriginalOrder = (choices: readonly string[]): DisplayChoice[] => {
  return choices.map((text, originalIndex) => ({ text, originalIndex }))
}

// 同じ文字列からブラウザや実行環境に依存しない32bit seedを作る。
const hashString = (value: string): number => {
  let hash = 0x811c9dc5

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }

  return hash >>> 0
}

const createSeededRandom = (seed: number): (() => number) => {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0

    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)

    return ((value ^ (value >>> 14)) >>> 0) / 0x1_0000_0000
  }
}

/**
 * attemptと問題revisionから選択肢順を決める。
 * 旧保存データではversionがないため、導入前と同じ元順序を返して復元表示を変えない。
 */
export const createDisplayChoices = ({
  attemptId,
  questionIdentity,
  choices,
  choiceOrderVersion,
}: CreateDisplayChoicesInput): DisplayChoice[] => {
  const displayChoices = createOriginalOrder(choices)

  if (choiceOrderVersion !== CHOICE_ORDER_VERSION) {
    return displayChoices
  }

  const seedText = JSON.stringify([choiceOrderVersion, attemptId, questionIdentity])
  const random = createSeededRandom(hashString(seedText))

  for (let index = displayChoices.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    const currentChoice = displayChoices[index]

    displayChoices[index] = displayChoices[swapIndex]
    displayChoices[swapIndex] = currentChoice
  }

  return displayChoices
}

export const resolveDisplayChoice = (
  displayChoices: readonly DisplayChoice[],
  originalIndex: number,
): ResolvedDisplayChoice | null => {
  const displayIndex = displayChoices.findIndex((choice) => choice.originalIndex === originalIndex)

  if (displayIndex < 0) {
    return null
  }

  return {
    choice: displayChoices[displayIndex],
    displayIndex,
  }
}

/** 元indexの説明を取得しつつ、ラベルだけは現在の表示位置へ合わせる。 */
export const createDisplayWrongChoiceExplanations = (
  displayChoices: readonly DisplayChoice[],
  answerOriginalIndex: number,
  explanations: Readonly<Partial<Record<ChoiceLabel, string>>> | undefined,
): DisplayWrongChoiceExplanation[] => {
  return displayChoices.flatMap((choice, displayIndex) => {
    if (choice.originalIndex === answerOriginalIndex) {
      return []
    }

    const originalLabel = CHOICE_LABELS[choice.originalIndex]
    const displayLabel = CHOICE_LABELS[displayIndex]
    const text = originalLabel ? explanations?.[originalLabel] : undefined

    if (!displayLabel || typeof text !== 'string' || !text.trim()) {
      return []
    }

    return {
      label: displayLabel,
      originalIndex: choice.originalIndex,
      text,
    }
  })
}
