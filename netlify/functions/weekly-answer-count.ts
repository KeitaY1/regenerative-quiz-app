/*
 * 認証済みユーザーがローカル時間の今週に回答した件数を返すNetlify Function。
 * ブラウザのタイムゾーンoffsetをUTC境界へ変換してQuizAnswerを集計する。
 */
import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed } from './_shared/http'
import { prisma } from './_shared/prisma'

/** JavaScriptのgetTimezoneOffsetと同じ「UTC - ローカル」の分数から、月曜0時のUTC日時を求める。 */
const getWeekStartUtc = (timezoneOffsetMinutes: number): Date => {
  const now = new Date()

  // ローカルの年月日をUTC系getterで扱えるよう、offset分だけ仮想的にずらす。
  const localTimestamp = now.getTime() - timezoneOffsetMinutes * 60_000

  const localDate = new Date(localTimestamp)

  const dayOfWeek = localDate.getUTCDay()

  // 日曜は週末として6日前、それ以外は曜日番号から月曜までの日数を求める。
  const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1

  const localMondayMidnight = Date.UTC(
    localDate.getUTCFullYear(),
    localDate.getUTCMonth(),
    localDate.getUTCDate() - daysFromMonday,
    0,
    0,
    0,
    0,
  )

  // 仮想ローカル時刻で求めた月曜0時を、実際のUTC時刻へ戻す。
  return new Date(localMondayMidnight + timezoneOffsetMinutes * 60_000)
}

const handler: Handler = async (event) => {
  const startedAt = performance.now()

  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    const userId = await requireUserId(event)

    // クエリは整数文字列だけを許可し、過大なoffsetで集計範囲が崩れるのを防ぐ。
    const offsetText = event.queryStringParameters?.timezoneOffsetMinutes

    if (offsetText !== undefined && !/^-?\d+$/.test(offsetText)) {
      throw new FunctionError('INVALID_REQUEST')
    }

    const timezoneOffsetMinutes = Number(offsetText ?? 0)

    if (!Number.isSafeInteger(timezoneOffsetMinutes) || Math.abs(timezoneOffsetMinutes) > 24 * 60) {
      throw new FunctionError('INVALID_REQUEST')
    }

    // sessionの所有者条件を通じて、認証ユーザーの回答だけを週初以降で数える。
    const dbStartedAt = performance.now()
    const count = await prisma.quizAnswer.count({
      where: {
        session: {
          userId,
        },
        answeredAt: {
          gte: getWeekStartUtc(timezoneOffsetMinutes),
        },
      },
    })
    const dbDuration = performance.now() - dbStartedAt

    return json(
      200,
      {
        count,
      },
      {
        serverTiming: {
          startedAt,
          metrics: [
            {
              name: 'db',
              duration: dbDuration,
            },
          ],
        },
      },
    )
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
