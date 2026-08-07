/*
 * 公開中の問題カタログ取得を、認証付き・公開Functionの双方から再利用するService。
 * 呼び出し元がアクセス可否を決め、この層は公開対象のDB条件とレスポンス変換だけを担う。
 */
import { prisma } from './prisma'

export const listPublishedQuestions = async () => {
  // draft・archived・無効カテゴリ・current revision未設定の問題は配信対象から除く。
  const questions = await prisma.question.findMany({
    where: {
      status: 'published',
      currentRevisionId: {
        not: null,
      },
      currentRevision: {
        is: {
          category: {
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

  return questions.flatMap((question) => {
    const revision = question.currentRevision

    // relationが取得時点で欠けていても、不完全な問題をレスポンスへ含めない。
    if (!revision) {
      return []
    }

    // DBのQuestion本体とrevisionを、クライアントがキャッシュする単一の問題形式へ平坦化する。
    return [
      {
        id: question.id,
        sourceId: question.sourceId,
        revisionId: revision.id,
        category: revision.categoryCode,
        questionType: revision.questionType,
        question: revision.questionText,
        choices: revision.choices,
        answerIndex: revision.correctAnswerIndex,
        explanation: revision.explanation,
        keyTerms: revision.keyTerms,
        wrongChoiceExplanation: revision.wrongChoiceExplanations,
      },
    ]
  })
}

export const getQuestionCatalog = async () => {
  const catalog = await prisma.questionCatalogMeta.findUnique({
    where: {
      id: 1,
    },
  })

  return {
    // BigIntはJSON.stringifyできないため文字列化し、未作成時は初期値0として返す。
    version: catalog?.version.toString() ?? '0',
    updatedAt: catalog?.updatedAt.toISOString() ?? null,
  }
}
