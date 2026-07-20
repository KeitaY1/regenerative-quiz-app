import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { prisma } from './_shared/prisma'

const getWeekStartUtc = (timezoneOffsetMinutes: number): Date => {
  const now = new Date()

  const localTimestamp = now.getTime() - timezoneOffsetMinutes * 60_000

  const localDate = new Date(localTimestamp)

  const dayOfWeek = localDate.getUTCDay()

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

  return new Date(localMondayMidnight + timezoneOffsetMinutes * 60_000)
}

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    const userId = await requireUserId(event)

    const offsetText = event.queryStringParameters?.timezoneOffsetMinutes

    const timezoneOffsetMinutes = Number(offsetText ?? 0)

    if (
      !Number.isFinite(timezoneOffsetMinutes) ||
      !Number.isInteger(timezoneOffsetMinutes) ||
      Math.abs(timezoneOffsetMinutes) > 24 * 60
    ) {
      throw new Error('INVALID_REQUEST')
    }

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

    return json(200, {
      count,
    })
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
