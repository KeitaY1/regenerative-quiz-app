export type JstWeek = {
  weekKey: string
  startsAt: Date
  endsAt: Date
}

const JST_OFFSET_MILLISECONDS = 9 * 60 * 60 * 1000
const WEEK_MILLISECONDS = 7 * 24 * 60 * 60 * 1000

const formatDateKey = (date: Date): string => {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

/** ブラウザや実行環境のtimezoneに依存せず、JST月曜始まりの週を返す。 */
export const getJstWeek = (now: Date = new Date()): JstWeek => {
  const jstDate = new Date(now.getTime() + JST_OFFSET_MILLISECONDS)
  const daysSinceMonday = (jstDate.getUTCDay() + 6) % 7
  const mondayAsUtc = Date.UTC(
    jstDate.getUTCFullYear(),
    jstDate.getUTCMonth(),
    jstDate.getUTCDate() - daysSinceMonday,
  )
  const startsAt = new Date(mondayAsUtc - JST_OFFSET_MILLISECONDS)

  return {
    weekKey: formatDateKey(new Date(mondayAsUtc)),
    startsAt,
    endsAt: new Date(startsAt.getTime() + WEEK_MILLISECONDS),
  }
}

export const getPreviousWeekKey = (week: JstWeek): string => {
  return getJstWeek(new Date(week.startsAt.getTime() - 1)).weekKey
}
