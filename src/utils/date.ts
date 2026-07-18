export const toDateOnly = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const getTodayDateOnly = (): string => toDateOnly(new Date())

export const addDays = (dateText: string, days: number): string => {
  const date = new Date(`${dateText}T00:00:00`)
  date.setDate(date.getDate() + days)
  return toDateOnly(date)
}

export const isDueTodayOrEarlier = (dateText: string): boolean => {
  return dateText <= getTodayDateOnly()
}

export const formatJapaneseDate = (input: string | Date): string => {
  const date = typeof input === 'string' ? new Date(input) : input
  const weekdays = ['日', '月', '火', '水', '木', '金', '土']
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日（${weekdays[date.getDay()]}）`
}

export const formatShortDate = (input: string | Date): string => {
  const date = typeof input === 'string' ? new Date(input) : input
  const weekdays = ['日', '月', '火', '水', '木', '金', '土']
  return `${date.getMonth() + 1}/${date.getDate()}（${weekdays[date.getDay()]}）`
}

export const formatDateTime = (input: string | Date): string => {
  const date = typeof input === 'string' ? new Date(input) : input
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${month}/${day} ${hour}:${minute}`
}

export const getWeekRange = (baseDate = new Date()): { start: Date; end: Date } => {
  const start = new Date(baseDate)
  const day = start.getDay()
  const diff = day === 0 ? -6 : 1 - day // 月曜始まり
  start.setDate(start.getDate() + diff)
  start.setHours(0, 0, 0, 0)

  const end = new Date(start)
  end.setDate(start.getDate() + 7)
  end.setMilliseconds(-1)

  return { start, end }
}

export const isWithin = (input: string, start: Date, end: Date): boolean => {
  const target = new Date(input)
  return start <= target && target <= end
}

export const daysBetweenDateOnly = (older: string, newer: string): number => {
  const olderDate = new Date(`${older}T00:00:00`)
  const newerDate = new Date(`${newer}T00:00:00`)
  return Math.round((newerDate.getTime() - olderDate.getTime()) / (1000 * 60 * 60 * 24))
}
