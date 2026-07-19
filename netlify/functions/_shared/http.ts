import type { HandlerEvent, HandlerResponse } from '@netlify/functions'

export const json = (statusCode: number, body: unknown): HandlerResponse => {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
    body: JSON.stringify(body),
  }
}

export const parseJsonBody = <T>(event: HandlerEvent): T => {
  if (!event.body) {
    throw new Error('INVALID_REQUEST')
  }

  try {
    return JSON.parse(event.body) as T
  } catch {
    throw new Error('INVALID_REQUEST')
  }
}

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
