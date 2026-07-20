import type { HandlerEvent, HandlerResponse } from '@netlify/functions'
import { FunctionError } from './functionError'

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
