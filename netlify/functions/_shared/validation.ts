// HTTP入力やDBのJSON値をunknownから絞り込むための、副作用を持たない共通型ガード。
export const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export const isNonEmptyString = (value: unknown): value is string => {
  return typeof value === 'string' && value.trim().length > 0
}

export const isPositiveInteger = (value: unknown): value is number => {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export const isPositiveInt32 = (value: unknown): value is number => {
  return isPositiveInteger(value) && value <= 2_147_483_647
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const isUuid = (value: unknown): value is string => {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}
