/*
 * 問題カタログのversionと更新日時を返すNetlify Function。
 * クライアントはこの値をIndexedDB内の問題データを更新するかの判定に使う。
 */
import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { prisma } from './_shared/prisma'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    // 問題データと同様、カタログ情報も認証済みユーザーだけに公開する。
    await requireUserId(event)

    // カタログ全体で1行だけ使うメタデータを、固定IDで取得する。
    const catalog = await prisma.questionCatalogMeta.findUnique({
      where: {
        id: 1,
      },
    })

    return json(200, {
      // BigIntはJSON.stringifyできないため文字列化し、未作成時は初期値0として返す。
      version: catalog?.version.toString() ?? '0',
      updatedAt: catalog?.updatedAt.toISOString() ?? null,
    })
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
