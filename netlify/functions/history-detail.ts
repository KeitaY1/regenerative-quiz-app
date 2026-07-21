/*
 * 学習履歴を1件取得するNetlify Function。
 * 履歴IDと認証ユーザーを同じ検索条件に含め、検証済みの問題スナップショット付きで返す。
 */
import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed } from './_shared/http'
import { mapQuizSessionToHistory } from './_shared/historyMapper'
import { prisma } from './_shared/prisma'
import { isNonEmptyString } from './_shared/validation'

const handler: Handler = async (event) => {
  try {
    // 読み取り専用APIなので、認証やDB検索の前に未対応メソッドを終了する。
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    const userId = await requireUserId(event)

    // URL由来のIDは空文字とDB列長を検証してから検索へ使う。
    const historyId = event.queryStringParameters?.historyId

    if (!isNonEmptyString(historyId) || historyId.length > 100) {
      throw new FunctionError('INVALID_REQUEST')
    }

    // idだけで検索せず所有者も条件に含め、他ユーザーの履歴内容を返さない。
    const session = await prisma.quizSession.findFirst({
      where: {
        id: historyId,
        userId,
      },
      include: {
        answers: {
          orderBy: {
            order: 'asc',
          },
        },
      },
    })

    // 未存在と所有者不一致を同じ404にし、別ユーザーの履歴IDの有無を推測させない。
    if (!session) {
      throw new FunctionError('NOT_FOUND')
    }

    // DBのJSONはMapperで検証し、回答順とスナップショットをAPI形式へ変換する。
    return json(200, mapQuizSessionToHistory(session))
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
