import { Prisma } from '../../../generated/prisma/client'
import { FunctionError } from './functionError'
import { getJstWeek, getPreviousWeekKey } from './jstWeek'
import { prisma } from './prisma'
import {
  CONFIRMATION_TEST_CATEGORIES,
  CONFIRMATION_TEST_QUESTION_COUNT,
  CONFIRMATION_TEST_SAMPLING_VERSION,
  isConfirmationTestCategory,
  isConfirmationTestQuestionType,
  sampleConfirmationTestQuestions,
  type ConfirmationTestCategory,
} from './confirmationTestSampling'
import {
  createConfirmationTestQuestionSnapshot,
  parseConfirmationTestQuestionSnapshot,
} from './confirmationTestSnapshot'
import {
  evaluateConfirmationTestAnswers,
  getMutableAttemptFailureCode,
} from './confirmationTestRules'
import {
  assertCompleteConfirmationTestWeek,
  isCompleteConfirmationTestWeek,
  keepAttemptsWithCompleteConfirmationTestWeek,
} from './confirmationTestWeekValidation'

const CHOICE_ORDER_VERSION = 1
const TRANSACTION_RETRY_COUNT = 3

type TransactionClient = Prisma.TransactionClient

const withSerializableTransaction = async <T>(
  operation: (transaction: TransactionClient) => Promise<T>,
): Promise<T> => {
  for (let attempt = 0; attempt < TRANSACTION_RETRY_COUNT; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      })
    } catch (error) {
      const canRetry =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034'

      if (!canRetry || attempt === TRANSACTION_RETRY_COUNT - 1) throw error
    }
  }

  throw new Error('transaction retry failed')
}

const expirePastAttempts = async (now: Date): Promise<void> => {
  await prisma.confirmationTestAttempt.updateMany({
    where: {
      status: 'in_progress',
      confirmationTestWeek: { endsAt: { lte: now } },
    },
    data: {
      status: 'expired',
      expiredAt: now,
    },
  })
}

const keepCompleteSubmittedAttempts = <
  T extends {
    confirmationTestWeek: Parameters<typeof assertCompleteConfirmationTestWeek>[0] & {
      weekKey: string
    }
  },
>(
  attempts: readonly T[],
): T[] => {
  return keepAttemptsWithCompleteConfirmationTestWeek(attempts, (attempt) => {
    // 破損した確認テストだけを除外し、独立した通常クイズ履歴の取得を妨げない。
    console.error('[Confirmation Test] 提出済みWeekの完全性検証に失敗しました。', {
      weekKey: attempt.confirmationTestWeek.weekKey,
    })
  })
}

const getOrCreateCurrentWeek = async (now: Date) => {
  const jstWeek = getJstWeek(now)
  const existingWeek = await prisma.confirmationTestWeek.findUnique({
    where: { weekKey: jstWeek.weekKey },
    include: {
      questions: {
        select: { order: true, questionRevisionId: true, questionSnapshot: true },
      },
    },
  })

  if (existingWeek) {
    assertCompleteConfirmationTestWeek(existingWeek)
    return existingWeek
  }

  const activeCategoryRows = await prisma.questionCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    select: { code: true },
  })
  const activeCategories: ConfirmationTestCategory[] = []
  for (const category of activeCategoryRows) {
    if (!isConfirmationTestCategory(category.code)) {
      throw new FunctionError('CONFIRMATION_TEST_UNAVAILABLE')
    }
    activeCategories.push(category.code)
  }
  if (activeCategories.length === 0) {
    throw new FunctionError('CONFIRMATION_TEST_UNAVAILABLE')
  }

  const revisions = await prisma.questionRevision.findMany({
    where: {
      currentForQuestion: { is: { status: 'published' } },
      category: { is: { isActive: true } },
      categoryCode: { in: activeCategories },
    },
    include: {
      question: { select: { sourceId: true } },
    },
  })

  const previousWeek = await prisma.confirmationTestWeek.findUnique({
    where: { weekKey: getPreviousWeekKey(jstWeek) },
    include: {
      questions: { select: { questionSnapshot: true } },
    },
  })
  const previousQuestionIds = new Set(
    previousWeek?.questions.map(
      (question) => parseConfirmationTestQuestionSnapshot(question.questionSnapshot).id,
    ) ?? [],
  )

  const activeCategorySet = new Set(activeCategories)
  const eligibleRevisions = revisions.flatMap((revision) => {
    if (
      !isConfirmationTestCategory(revision.categoryCode) ||
      !activeCategorySet.has(revision.categoryCode) ||
      !isConfirmationTestQuestionType(revision.questionType)
    ) {
      return []
    }

    return [
      {
        ...revision,
        category: revision.categoryCode,
        questionType: revision.questionType,
        revisionId: revision.id,
      },
    ]
  })
  let preparedQuestions: Array<{
    questionRevisionId: string
    order: number
    questionSnapshot: Prisma.InputJsonObject
  }>
  try {
    const sampled = sampleConfirmationTestQuestions({
      activeCategories,
      weekKey: jstWeek.weekKey,
      previousQuestionIds,
      candidates: eligibleRevisions,
    })
    preparedQuestions = sampled.questions.map((revision, index) => ({
      questionRevisionId: revision.id,
      order: index + 1,
      questionSnapshot: createConfirmationTestQuestionSnapshot(revision),
    }))

    if (
      !isCompleteConfirmationTestWeek({
        questionCount: CONFIRMATION_TEST_QUESTION_COUNT,
        samplingVersion: CONFIRMATION_TEST_SAMPLING_VERSION,
        activeCategories,
        questions: preparedQuestions,
      })
    ) {
      throw new Error('新規確認テスト週のsnapshotが不完全です。')
    }
  } catch {
    throw new FunctionError('CONFIRMATION_TEST_UNAVAILABLE')
  }

  try {
    // nested createにより、50問すべて揃う前の週マスターが他リクエストへ露出しない。
    return await prisma.confirmationTestWeek.create({
      data: {
        weekKey: jstWeek.weekKey,
        startsAt: jstWeek.startsAt,
        endsAt: jstWeek.endsAt,
        questionCount: CONFIRMATION_TEST_QUESTION_COUNT,
        samplingVersion: CONFIRMATION_TEST_SAMPLING_VERSION,
        questions: {
          create: preparedQuestions,
        },
      },
    })
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      throw error
    }

    // 週初めの同時アクセスで先に作成された、完成済みの共通セットを再利用する。
    const concurrentlyCreatedWeek = await prisma.confirmationTestWeek.findUnique({
      where: { weekKey: jstWeek.weekKey },
      include: {
        questions: {
          select: { order: true, questionRevisionId: true, questionSnapshot: true },
        },
      },
    })
    if (!concurrentlyCreatedWeek) throw error
    assertCompleteConfirmationTestWeek(concurrentlyCreatedWeek)
    return concurrentlyCreatedWeek
  }
}

const createCategoryStats = (
  questions: Array<{
    questionSnapshot: Prisma.JsonValue
    answers?: Array<{ selectedAnswerIndex: number }>
  }>,
) => {
  const stats = new Map<string, { category: string; correctCount: number; questionCount: number }>()

  for (const question of questions) {
    const snapshot = parseConfirmationTestQuestionSnapshot(question.questionSnapshot)
    const current = stats.get(snapshot.category) ?? {
      category: snapshot.category,
      correctCount: 0,
      questionCount: 0,
    }
    current.questionCount += 1
    if (question.answers?.[0]?.selectedAnswerIndex === snapshot.answerIndex) {
      current.correctCount += 1
    }
    stats.set(snapshot.category, current)
  }

  return CONFIRMATION_TEST_CATEGORIES.flatMap((category) => {
    const stat = stats.get(category)
    return stat
      ? [
          {
            ...stat,
            correctRate: Math.round((stat.correctCount / stat.questionCount) * 100),
          },
        ]
      : []
  })
}

const mapSubmittedSummary = (attempt: {
  id: string
  submittedAt: Date | null
  correctCount: number | null
  confirmationTestWeek: { weekKey: string; questionCount: number }
}) => ({
  attemptId: attempt.id,
  weekKey: attempt.confirmationTestWeek.weekKey,
  submittedAt: attempt.submittedAt,
  correctCount: attempt.correctCount ?? 0,
  questionCount: attempt.confirmationTestWeek.questionCount,
  correctRate: Math.round(
    ((attempt.correctCount ?? 0) / attempt.confirmationTestWeek.questionCount) * 100,
  ),
})

const listRecentResults = async (userId: string, take = 3) => {
  const attempts = await prisma.confirmationTestAttempt.findMany({
    where: { userId, status: 'submitted' },
    orderBy: { submittedAt: 'desc' },
    take,
    include: {
      confirmationTestWeek: {
        select: {
          weekKey: true,
          questionCount: true,
          samplingVersion: true,
          questions: {
            select: { order: true, questionRevisionId: true, questionSnapshot: true },
          },
        },
      },
    },
  })
  return keepCompleteSubmittedAttempts(attempts).map(mapSubmittedSummary)
}

export const getConfirmationTestOverview = async (userId: string, now = new Date()) => {
  await expirePastAttempts(now)
  const week = await getOrCreateCurrentWeek(now)
  const attempt = await prisma.confirmationTestAttempt.findUnique({
    where: {
      confirmationTestWeekId_userId: {
        confirmationTestWeekId: week.id,
        userId,
      },
    },
    include: { _count: { select: { answers: true } } },
  })

  return {
    state: attempt?.status === 'submitted' ? 'submitted' : attempt ? 'in_progress' : 'not_started',
    attemptId: attempt?.id ?? null,
    answeredCount: attempt?._count.answers ?? 0,
    questionCount: week.questionCount,
    submittedAt: attempt?.submittedAt ?? null,
    currentResult:
      attempt?.status === 'submitted'
        ? {
            correctCount: attempt.correctCount ?? 0,
            questionCount: week.questionCount,
            correctRate: Math.round(((attempt.correctCount ?? 0) / week.questionCount) * 100),
          }
        : null,
    startsAt: week.startsAt,
    endsAt: week.endsAt,
    recentResults: await listRecentResults(userId),
  }
}

const getAttemptForDisplay = async (userId: string, attemptId: string, now: Date) => {
  await expirePastAttempts(now)
  const attempt = await prisma.confirmationTestAttempt.findFirst({
    where: { id: attemptId, userId },
    include: {
      answers: true,
      confirmationTestWeek: {
        include: { questions: { orderBy: { order: 'asc' } } },
      },
    },
  })

  if (!attempt) throw new FunctionError('NOT_FOUND')
  assertCompleteConfirmationTestWeek(attempt.confirmationTestWeek)
  if (attempt.status === 'submitted') throw new FunctionError('ALREADY_SUBMITTED')
  if (attempt.status === 'expired' || attempt.confirmationTestWeek.endsAt <= now) {
    throw new FunctionError('WEEK_EXPIRED')
  }

  const answersByQuestionId = new Map(
    attempt.answers.map((answer) => [
      answer.confirmationTestQuestionId,
      answer.selectedAnswerIndex,
    ]),
  )

  return {
    attemptId: attempt.id,
    status: attempt.status,
    choiceOrderVersion: attempt.choiceOrderVersion,
    startedAt: attempt.startedAt,
    startsAt: attempt.confirmationTestWeek.startsAt,
    endsAt: attempt.confirmationTestWeek.endsAt,
    questionCount: attempt.confirmationTestWeek.questionCount,
    answeredCount: attempt.answers.length,
    questions: attempt.confirmationTestWeek.questions.map((question) => {
      const snapshot = parseConfirmationTestQuestionSnapshot(question.questionSnapshot)
      return {
        id: question.id,
        questionId: snapshot.id,
        revisionId: snapshot.revisionId,
        order: question.order,
        category: snapshot.category,
        question: snapshot.question,
        choices: snapshot.choices,
        selectedAnswerIndex: answersByQuestionId.get(question.id) ?? null,
      }
    }),
  }
}

export const startConfirmationTestAttempt = async (userId: string, now = new Date()) => {
  await expirePastAttempts(now)
  const week = await getOrCreateCurrentWeek(now)

  let attempt = await prisma.confirmationTestAttempt.findUnique({
    where: {
      confirmationTestWeekId_userId: {
        confirmationTestWeekId: week.id,
        userId,
      },
    },
  })

  if (!attempt) {
    try {
      attempt = await prisma.confirmationTestAttempt.create({
        data: {
          confirmationTestWeekId: week.id,
          userId,
          choiceOrderVersion: CHOICE_ORDER_VERSION,
        },
      })
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error
      }
      attempt = await prisma.confirmationTestAttempt.findUnique({
        where: {
          confirmationTestWeekId_userId: {
            confirmationTestWeekId: week.id,
            userId,
          },
        },
      })
    }
  }

  if (!attempt) throw new Error('confirmation test attempt was not created')
  if (attempt.status === 'submitted') {
    return { status: 'submitted' as const, attemptId: attempt.id }
  }

  return getAttemptForDisplay(userId, attempt.id, now)
}

export const getConfirmationTestAttempt = (userId: string, attemptId: string, now = new Date()) =>
  getAttemptForDisplay(userId, attemptId, now)

const resolveMutableAttempt = async (
  transaction: TransactionClient,
  userId: string,
  attemptId: string,
  now: Date,
) => {
  const locked = await transaction.confirmationTestAttempt.updateMany({
    where: {
      id: attemptId,
      userId,
      status: 'in_progress',
      confirmationTestWeek: { endsAt: { gt: now } },
    },
    data: { updatedAt: now },
  })

  if (locked.count === 1) {
    return transaction.confirmationTestAttempt.findUniqueOrThrow({ where: { id: attemptId } })
  }

  const attempt = await transaction.confirmationTestAttempt.findFirst({
    where: { id: attemptId, userId },
    include: { confirmationTestWeek: { select: { endsAt: true } } },
  })
  const failureCode = getMutableAttemptFailureCode(attempt, now)
  if (failureCode) throw new FunctionError(failureCode)
  throw new Error('確認テストAttemptの更新状態を確定できませんでした。')
}

export const saveConfirmationTestAnswer = async (input: {
  userId: string
  attemptId: string
  confirmationTestQuestionId: string
  selectedAnswerIndex: number
  now?: Date
}) => {
  const now = input.now ?? new Date()
  await expirePastAttempts(now)

  return withSerializableTransaction(async (transaction) => {
    const attempt = await resolveMutableAttempt(transaction, input.userId, input.attemptId, now)
    const question = await transaction.confirmationTestQuestion.findFirst({
      where: {
        id: input.confirmationTestQuestionId,
        confirmationTestWeekId: attempt.confirmationTestWeekId,
      },
    })
    if (!question) throw new FunctionError('QUESTION_NOT_FOUND')

    const snapshot = parseConfirmationTestQuestionSnapshot(question.questionSnapshot)
    if (
      !Number.isInteger(input.selectedAnswerIndex) ||
      input.selectedAnswerIndex < 0 ||
      input.selectedAnswerIndex >= snapshot.choices.length
    ) {
      throw new FunctionError('INVALID_REQUEST')
    }

    const answer = await transaction.confirmationTestAnswer.upsert({
      where: {
        attemptId_confirmationTestQuestionId: {
          attemptId: attempt.id,
          confirmationTestQuestionId: question.id,
        },
      },
      create: {
        attemptId: attempt.id,
        confirmationTestQuestionId: question.id,
        selectedAnswerIndex: input.selectedAnswerIndex,
      },
      update: { selectedAnswerIndex: input.selectedAnswerIndex },
    })
    const answeredCount = await transaction.confirmationTestAnswer.count({
      where: { attemptId: attempt.id },
    })

    return {
      questionId: answer.confirmationTestQuestionId,
      selectedAnswerIndex: answer.selectedAnswerIndex,
      savedAt: answer.updatedAt,
      answeredCount,
    }
  })
}

export const submitConfirmationTestAttempt = async (
  userId: string,
  attemptId: string,
  now = new Date(),
) => {
  await expirePastAttempts(now)

  await withSerializableTransaction(async (transaction) => {
    const existingAttempt = await transaction.confirmationTestAttempt.findFirst({
      where: { id: attemptId, userId },
    })
    if (!existingAttempt) throw new FunctionError('NOT_FOUND')
    if (existingAttempt.status === 'submitted') return

    await resolveMutableAttempt(transaction, userId, attemptId, now)
    const attempt = await transaction.confirmationTestAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: {
        answers: true,
        confirmationTestWeek: {
          include: { questions: { orderBy: { order: 'asc' } } },
        },
      },
    })
    assertCompleteConfirmationTestWeek(attempt.confirmationTestWeek)
    const evaluation = evaluateConfirmationTestAnswers({
      questions: attempt.confirmationTestWeek.questions.map((question) => {
        const snapshot = parseConfirmationTestQuestionSnapshot(question.questionSnapshot)
        return {
          id: question.id,
          order: question.order,
          correctAnswerIndex: snapshot.answerIndex,
        }
      }),
      answers: attempt.answers,
    })

    if (evaluation.unansweredOrders.length > 0) {
      throw new FunctionError('INCOMPLETE', { unansweredOrders: evaluation.unansweredOrders })
    }

    const updated = await transaction.confirmationTestAttempt.updateMany({
      where: { id: attemptId, userId, status: 'in_progress' },
      data: { status: 'submitted', submittedAt: now, correctCount: evaluation.correctCount },
    })
    if (updated.count !== 1) throw new Error('提出状態の更新中に競合が発生しました。')
  })

  return getConfirmationTestResult(userId, attemptId)
}

export const getConfirmationTestResult = async (userId: string, attemptId: string) => {
  const attempt = await prisma.confirmationTestAttempt.findFirst({
    where: { id: attemptId, userId, status: 'submitted' },
    include: {
      answers: true,
      confirmationTestWeek: {
        include: {
          questions: {
            orderBy: { order: 'asc' },
            include: { answers: { where: { attemptId } } },
          },
        },
      },
    },
  })
  if (!attempt) throw new FunctionError('NOT_FOUND')
  assertCompleteConfirmationTestWeek(attempt.confirmationTestWeek)

  const answersByQuestionId = new Map(
    attempt.answers.map((answer) => [
      answer.confirmationTestQuestionId,
      answer.selectedAnswerIndex,
    ]),
  )
  const categoryStats = createCategoryStats(attempt.confirmationTestWeek.questions)
  const weakCategories = categoryStats
    .filter((stat) => stat.correctCount < stat.questionCount)
    .sort(
      (left, right) =>
        left.correctRate - right.correctRate || left.category.localeCompare(right.category),
    )
    .slice(0, 2)
    .map((stat) => stat.category)

  return {
    attemptId: attempt.id,
    weekKey: attempt.confirmationTestWeek.weekKey,
    submittedAt: attempt.submittedAt,
    choiceOrderVersion: attempt.choiceOrderVersion,
    correctCount: attempt.correctCount ?? 0,
    questionCount: attempt.confirmationTestWeek.questionCount,
    correctRate: Math.round(
      ((attempt.correctCount ?? 0) / attempt.confirmationTestWeek.questionCount) * 100,
    ),
    categoryStats,
    weakCategories,
    recentResults: await listRecentResults(userId),
    questions: attempt.confirmationTestWeek.questions.map((question) => ({
      confirmationTestQuestionId: question.id,
      order: question.order,
      selectedAnswerIndex: answersByQuestionId.get(question.id) ?? null,
      ...parseConfirmationTestQuestionSnapshot(question.questionSnapshot),
    })),
  }
}

export const listSubmittedConfirmationTests = async (userId: string) => {
  const attempts = await prisma.confirmationTestAttempt.findMany({
    where: { userId, status: 'submitted' },
    orderBy: { submittedAt: 'desc' },
    include: {
      confirmationTestWeek: {
        include: {
          questions: {
            select: { order: true, questionRevisionId: true, questionSnapshot: true },
          },
        },
      },
    },
  })

  return keepCompleteSubmittedAttempts(attempts).map((attempt) => ({
    ...mapSubmittedSummary(attempt),
    categories: [
      ...new Set(
        attempt.confirmationTestWeek.questions.map(
          (question) => parseConfirmationTestQuestionSnapshot(question.questionSnapshot).category,
        ),
      ),
    ],
  }))
}
