import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { listSubmittedConfirmationTests } from './_shared/confirmationTestService'
import { handleFunctionError } from './_shared/errors'
import { listQuizHistories } from './_shared/historyService'
import { json, methodNotAllowed } from './_shared/http'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') return methodNotAllowed(['GET'])
    const userId = await requireUserId(event)
    const [quizHistories, confirmationTests] = await Promise.all([
      listQuizHistories(userId),
      listSubmittedConfirmationTests(userId),
    ])

    // 一覧表示だけを統合し、通常クイズの分析API・集計クエリには確認テストを混在させない。
    const histories = [
      ...quizHistories.map((history) => ({
        kind: 'quiz' as const,
        id: history.id,
        completedAt: history.completedAt,
        categories: history.categories,
        questionCount: history.questionCount,
        correctCount: history.correctCount,
        correctRate: history.correctRate,
        mode: history.mode,
      })),
      ...confirmationTests.map((test) => ({
        kind: 'confirmation_test' as const,
        id: test.attemptId,
        completedAt: test.submittedAt,
        categories: test.categories,
        questionCount: test.questionCount,
        correctCount: test.correctCount,
        correctRate: test.correctRate,
        weekKey: test.weekKey,
      })),
    ].sort(
      (left, right) =>
        new Date(right.completedAt ?? 0).getTime() - new Date(left.completedAt ?? 0).getTime(),
    )

    return json(200, histories)
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
