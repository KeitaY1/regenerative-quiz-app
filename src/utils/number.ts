export const calculateRate = (numerator: number, denominator: number): number => {
  if (denominator <= 0) return 0
  return Math.round((numerator / denominator) * 100)
}

export const formatSignedNumber = (value: number, suffix = ''): string => {
  if (value > 0) return `+${value}${suffix}`
  if (value < 0) return `${value}${suffix}`
  return `±0${suffix}`
}

export const clamp = (value: number, min: number, max: number): number => {
  return Math.min(Math.max(value, min), max)
}
