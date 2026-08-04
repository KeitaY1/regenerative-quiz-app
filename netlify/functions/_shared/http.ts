/* Netlify FunctionsのJSONレスポンス、JSONボディ解析、405応答を共通化する。 */
import type { HandlerEvent, HandlerResponse } from '@netlify/functions'
import { FunctionError } from './functionError'

export type ServerTimingMetric = {
  name: string
  duration: number
}

type JsonResponseOptions = {
  serverTiming?: {
    startedAt: number
    metrics: ServerTimingMetric[]
  }
}

const formatServerTiming = (metrics: ServerTimingMetric[]): string => {
  return metrics
    .filter((metric) => /^[a-z][a-z0-9_-]*$/i.test(metric.name))
    .filter((metric) => Number.isFinite(metric.duration))
    .map((metric) => `${metric.name};dur=${Math.max(0, metric.duration).toFixed(1)}`)
    .join(', ')
}

// 認証ユーザーごとのデータを扱うため、共通レスポンスはブラウザやCDNへ保存させない。
export const json = (
  statusCode: number,
  body: unknown,
  options: JsonResponseOptions = {},
): HandlerResponse => {
  const serializeStartedAt = performance.now()
  const serializedBody = JSON.stringify(body)
  const serializeDuration = performance.now() - serializeStartedAt
  const serverTiming = options.serverTiming
    ? formatServerTiming([
        {
          name: 'total',
          duration: performance.now() - options.serverTiming.startedAt,
        },
        ...options.serverTiming.metrics,
        {
          name: 'serialize',
          duration: serializeDuration,
        },
      ])
    : ''

  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...(serverTiming ? { 'server-timing': serverTiming } : {}),
    },
    body: serializedBody,
  }
}

/** リクエストボディをunknownとして解析し、構造検証は各APIのparserへ委ねる。 */
export const parseJsonBody = (event: HandlerEvent): unknown => {
  if (!event.body) {
    throw new FunctionError('INVALID_REQUEST')
  }

  try {
    const parsedBody: unknown = JSON.parse(event.body)

    return parsedBody
  } catch {
    throw new FunctionError('INVALID_REQUEST')
  }
}

// Allowヘッダーを付け、クライアントが利用可能なメソッドを判別できるようにする。
export const methodNotAllowed = (allowedMethods: string[]): HandlerResponse => {
  return {
    ...json(405, {
      message: '許可されていないHTTPメソッドです。',
    }),
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      allow: allowedMethods.join(', '),
    },
  }
}
