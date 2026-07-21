/*
 * 認証済みユーザーのブックマーク一覧・登録・解除を扱うNetlify Function。
 * すべてのDB条件にトークンから得たユーザーIDを含め、他ユーザーのデータを操作させない。
 */
import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { FunctionError } from './_shared/functionError'
import { json, methodNotAllowed, parseJsonBody } from './_shared/http'
import { prisma } from './_shared/prisma'
import { isPositiveInt32, isRecord } from './_shared/validation'

// JSONボディ由来の値は数値型、クエリ由来の値は10進文字列として別々に検証する。
const validateQuestionId = (questionId: unknown): number => {
  if (!isPositiveInt32(questionId)) {
    throw new FunctionError('INVALID_REQUEST')
  }

  return questionId
}

const parseQuestionIdQuery = (questionId: string | undefined): number => {
  if (!questionId || !/^[1-9]\d*$/.test(questionId)) {
    throw new FunctionError('INVALID_REQUEST')
  }

  return validateQuestionId(Number(questionId))
}

const handler: Handler = async (event) => {
  try {
    // メソッドにかかわらず、DBへ触れる前にアクセストークンを検証する。
    const userId = await requireUserId(event)

    if (event.httpMethod === 'GET') {
      // 作成日時の降順で、認証ユーザー自身のブックマークだけを返す。
      const bookmarks = await prisma.bookmark.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: 'desc',
        },
        select: {
          questionId: true,
          createdAt: true,
        },
      })

      return json(
        200,
        bookmarks.map((bookmark) => ({
          questionId: bookmark.questionId,
          createdAt: bookmark.createdAt.toISOString(),
        })),
      )
    }

    if (event.httpMethod === 'POST') {
      // JSON解析後もオブジェクト構造と問題IDを検証し、Prismaへ外部入力を直接渡さない。
      const body = parseJsonBody(event)

      if (!isRecord(body)) {
        throw new FunctionError('INVALID_REQUEST')
      }

      const questionId = validateQuestionId(body.questionId)

      // 非公開または存在しない問題を、新たなブックマーク対象にはできない。
      const question = await prisma.question.findFirst({
        where: {
          id: questionId,
          status: 'published',
        },
        select: {
          id: true,
        },
      })

      if (!question) {
        throw new FunctionError('QUESTION_NOT_FOUND')
      }

      // 同じ登録要求が再送されても複合主キーの重複にせず、既存行を返す。
      const bookmark = await prisma.bookmark.upsert({
        where: {
          userId_questionId: {
            userId,
            questionId,
          },
        },
        update: {},
        create: {
          userId,
          questionId,
        },
      })

      return json(201, {
        questionId: bookmark.questionId,
        createdAt: bookmark.createdAt.toISOString(),
      })
    }

    if (event.httpMethod === 'DELETE') {
      const questionId = parseQuestionIdQuery(event.queryStringParameters?.questionId)

      // deleteManyに所有者条件を含め、未登録の再削除も成功扱いにする。
      await prisma.bookmark.deleteMany({
        where: {
          userId,
          questionId,
        },
      })

      return {
        statusCode: 204,
      }
    }

    return methodNotAllowed(['GET', 'POST', 'DELETE'])
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
