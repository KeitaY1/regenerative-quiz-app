/*
 * クイズに利用可能な現在版の問題カタログを返すNetlify Function。
 * 公開中かつ有効テーマに属するcurrent revisionだけをAPI用のQuestionへ変換する。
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

    // 問題本文や正解を含むため、取得前にアクセストークンを検証する。
    await requireUserId(event)

    // draft・archived・無効テーマ・current revision未設定の問題は配信対象から除く。
    const questions = await prisma.question.findMany({
      where: {
        status: 'published',
        currentRevisionId: {
          not: null,
        },
        currentRevision: {
          is: {
            theme: {
              isActive: true,
            },
          },
        },
      },
      orderBy: {
        id: 'asc',
      },
      include: {
        currentRevision: true,
      },
    })

    return json(
      200,
      questions.flatMap((question) => {
        const revision = question.currentRevision

        // relationが取得時点で欠けていても、不完全な問題をレスポンスへ含めない。
        if (!revision) {
          return []
        }

        // DBのQuestion本体とrevisionを、クライアントがキャッシュする単一の問題形式へ平坦化する。
        return [
          {
            id: question.id,
            revisionId: revision.id,
            theme: revision.themeCode,
            difficulty: revision.difficulty,
            question: revision.questionText,
            choices: revision.choices,
            answerIndex: revision.correctAnswerIndex,
            explanation: revision.explanation,
            wrongChoiceExplanation: revision.wrongChoiceExplanations,
          },
        ]
      }),
    )
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
