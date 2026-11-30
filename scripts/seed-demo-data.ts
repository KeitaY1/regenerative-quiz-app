/*
 * ポートフォリオ用の学習データを、指定ユーザーに限って再生成する管理CLI。
 * 実行フラグと対象UUIDの再確認がない限り、DBへの書き込みは行わない。
 */
import { randomInt, randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { config } from 'dotenv'
import { PrismaPg } from '@prisma/adapter-pg'
import { Prisma, PrismaClient } from '../generated/prisma/client'
import { getJstWeek } from '../netlify/functions/_shared/jstWeek'
import { isUuid } from '../netlify/functions/_shared/validation'
import {
  CONFIRMATION_TEST_QUESTION_COUNT,
  isConfirmationTestCategory,
  isConfirmationTestQuestionType,
  sampleConfirmationTestQuestions,
  type ConfirmationTestCategory,
} from '../netlify/functions/_shared/confirmationTestSampling'
import {
  createConfirmationTestQuestionSnapshot,
  parseConfirmationTestQuestionSnapshot,
} from '../netlify/functions/_shared/confirmationTestSnapshot'
import { isCompleteConfirmationTestWeek } from '../netlify/functions/_shared/confirmationTestWeekValidation'
import { evaluateConfirmationTestAnswers } from '../netlify/functions/_shared/confirmationTestRules'
import { CHOICE_ORDER_VERSION } from '../src/types/quiz'

config({ path: '.env.local', quiet: true })

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const WEEK_MS = 7 * DAY_MS
const JST_OFFSET_MS = 9 * HOUR_MS
const CONFIRMATION_ENV = 'DEMO_DATA_SEED_CONFIRMATION'
const BOOKMARK_COUNT = 8
const CONFIRMATION_CORRECT_COUNTS = [22, 25, 28, 30, 33, 35, 38, 40, 42, 45] as const
const QUIZ_PLANS = [
  { daysAgo: 27, questionCount: 5, correctCount: 2 },
  { daysAgo: 23, questionCount: 10, correctCount: 5 },
  { daysAgo: 19, questionCount: 20, correctCount: 12 },
  { daysAgo: 15, questionCount: 30, correctCount: 20 },
  { daysAgo: 11, questionCount: 5, correctCount: 4 },
  { daysAgo: 7, questionCount: 10, correctCount: 8 },
  { daysAgo: 3, questionCount: 20, correctCount: 17 },
  { daysAgo: 0, questionCount: 30, correctCount: 26 },
] as const

class SeedError extends Error {}
type Db = Prisma.TransactionClient

type TestQuestion = {
  id: string
  order: number
  questionRevisionId: string
  questionSnapshot: unknown
}

type CurrentQuestion = {
  questionId: number
  revisionId: string
  answerIndex: number
  questionSnapshot: Prisma.InputJsonObject
}

const shuffle = <T>(items: readonly T[]): T[] => {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const selectAnswer = (correctIndex: number, isCorrect: boolean): number => {
  if (isCorrect) return correctIndex
  const wrongIndexes = [0, 1, 2, 3].filter((index) => index !== correctIndex)
  return wrongIndexes[randomInt(wrongIndexes.length)]
}

const getJstDayStart = (date: Date): number => {
  const local = new Date(date.getTime() + JST_OFFSET_MS)
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - JST_OFFSET_MS
}

const getAnswerTime = (start: Date, end: Date, index: number, count: number): Date =>
  new Date(
    start.getTime() + Math.floor(((end.getTime() - start.getTime()) * (index + 1)) / (count + 1)),
  )

/** dry-runと実行時に同じ検証を行い、書き込み前に全レコードを組み立てる。 */
const buildPlan = async (db: Db, userId: string, now: Date) => {
  const profile = await db.profile.findUnique({ where: { id: userId }, select: { id: true } })
  if (!profile) throw new SeedError('対象UUIDのprofilesレコードが存在しません。')

  const categoryRows = await db.questionCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    select: { code: true },
  })
  const activeCategories: ConfirmationTestCategory[] = categoryRows.map(({ code }) => {
    if (!isConfirmationTestCategory(code)) throw new SeedError('未対応の有効カテゴリがあります。')
    return code
  })
  if (activeCategories.length === 0) throw new SeedError('有効な問題カテゴリがありません。')

  // 既存の確認テストと同じ条件で、公開中のcurrent revisionを取得する。
  const revisions = await db.questionRevision.findMany({
    where: {
      currentForQuestion: { is: { status: 'published' } },
      category: { is: { isActive: true } },
      categoryCode: { in: activeCategories },
    },
    include: { question: { select: { sourceId: true } } },
  })
  const candidates = revisions.map((revision) => {
    if (
      !isConfirmationTestCategory(revision.categoryCode) ||
      !isConfirmationTestQuestionType(revision.questionType)
    ) {
      throw new SeedError(`問題ID ${revision.questionId} のカテゴリまたは問題形式が不正です。`)
    }
    return {
      ...revision,
      category: revision.categoryCode,
      revisionId: revision.id,
      questionType: revision.questionType,
    }
  })
  if (
    candidates.length < CONFIRMATION_TEST_QUESTION_COUNT ||
    new Set(candidates.map((q) => q.questionId)).size !== candidates.length
  ) {
    throw new SeedError(
      '50問以上の重複しない公開問題が必要です。問題インポート状態を確認してください。',
    )
  }

  const currentQuestions: CurrentQuestion[] = candidates.map((revision) => {
    try {
      // 既存の検証済みsnapshot生成を利用し、通常履歴にないrevisionNumberだけ除く。
      const { revisionNumber: _revisionNumber, ...questionSnapshot } =
        createConfirmationTestQuestionSnapshot(revision)
      return {
        questionId: revision.questionId,
        revisionId: revision.id,
        answerIndex: revision.correctAnswerIndex,
        questionSnapshot,
      }
    } catch {
      throw new SeedError(`問題ID ${revision.questionId} のsnapshotを生成できません。`)
    }
  })

  const currentWeek = getJstWeek(now)
  const weeks = CONFIRMATION_CORRECT_COUNTS.map((_, index) =>
    getJstWeek(
      new Date(
        currentWeek.startsAt.getTime() - (CONFIRMATION_CORRECT_COUNTS.length - index) * WEEK_MS,
      ),
    ),
  )
  const existingWeeks = await db.confirmationTestWeek.findMany({
    where: { weekKey: { in: weeks.map((week) => week.weekKey) } },
    include: { questions: { orderBy: { order: 'asc' } } },
  })
  const existingByKey = new Map(existingWeeks.map((week) => [week.weekKey, week]))

  const newWeeks: Prisma.ConfirmationTestWeekCreateManyInput[] = []
  const newWeekQuestions: Prisma.ConfirmationTestQuestionCreateManyInput[] = []
  const attempts: Prisma.ConfirmationTestAttemptCreateManyInput[] = []
  const testAnswers: Prisma.ConfirmationTestAnswerCreateManyInput[] = []

  for (const [index, week] of weeks.entries()) {
    const existing = existingByKey.get(week.weekKey)
    const weekId = existing?.id ?? randomUUID()
    let questions: TestQuestion[]
    if (existing) {
      // 共通週マスターは他ユーザーも参照するため、既存データは一切変更しない。
      if (
        existing.startsAt.getTime() !== week.startsAt.getTime() ||
        existing.endsAt.getTime() !== week.endsAt.getTime() ||
        !isCompleteConfirmationTestWeek(existing)
      ) {
        throw new SeedError(
          `確認テスト週 ${week.weekKey} が不完全または期間不整合です。既存データを変更せず中止します。`,
        )
      }
      questions = existing.questions
    } else {
      try {
        const sampled = sampleConfirmationTestQuestions({
          activeCategories,
          candidates,
          weekKey: week.weekKey,
        })
        const rows = sampled.questions.map((revision, questionIndex) => ({
          id: randomUUID(),
          confirmationTestWeekId: weekId,
          questionRevisionId: revision.id,
          order: questionIndex + 1,
          questionSnapshot: createConfirmationTestQuestionSnapshot(revision),
          createdAt: now,
        }))
        const weekRow = {
          id: weekId,
          ...week,
          questionCount: CONFIRMATION_TEST_QUESTION_COUNT,
          samplingVersion: sampled.samplingVersion,
          createdAt: now,
        }
        if (!isCompleteConfirmationTestWeek({ ...weekRow, questions: rows })) {
          throw new Error('Incomplete week')
        }
        newWeeks.push(weekRow)
        newWeekQuestions.push(...rows)
        questions = rows
      } catch {
        throw new SeedError(`確認テスト週 ${week.weekKey} の問題セットを生成できません。`)
      }
    }

    // 過去の各週の金曜19時（JST）に開始し、30分後に提出した状態を作る。
    const startedAt = new Date(week.startsAt.getTime() + 4 * DAY_MS + 19 * HOUR_MS)
    const submittedAt = new Date(startedAt.getTime() + 30 * 60_000)
    const attemptId = randomUUID()
    const correctIds = new Set(
      shuffle(questions)
        .slice(0, CONFIRMATION_CORRECT_COUNTS[index])
        .map((q) => q.id),
    )
    const evaluationQuestions = questions.map((q) => ({
      id: q.id,
      order: q.order,
      correctAnswerIndex: parseConfirmationTestQuestionSnapshot(q.questionSnapshot).answerIndex,
    }))
    const answers = evaluationQuestions.map((q, answerIndex) => {
      const answeredAt = getAnswerTime(startedAt, submittedAt, answerIndex, questions.length)
      return {
        attemptId,
        confirmationTestQuestionId: q.id,
        selectedAnswerIndex: selectAnswer(q.correctAnswerIndex, correctIds.has(q.id)),
        createdAt: answeredAt,
        updatedAt: answeredAt,
      }
    })
    const evaluation = evaluateConfirmationTestAnswers({ questions: evaluationQuestions, answers })
    if (
      evaluation.unansweredOrders.length !== 0 ||
      evaluation.correctCount !== CONFIRMATION_CORRECT_COUNTS[index]
    ) {
      throw new SeedError(`確認テスト週 ${week.weekKey} の採点結果が不正です。`)
    }
    attempts.push({
      id: attemptId,
      confirmationTestWeekId: weekId,
      userId,
      status: 'submitted',
      choiceOrderVersion: CHOICE_ORDER_VERSION,
      startedAt,
      submittedAt,
      updatedAt: submittedAt,
      expiredAt: null,
      correctCount: evaluation.correctCount,
    })
    testAnswers.push(...answers)
  }

  const sessions: Prisma.QuizSessionCreateManyInput[] = []
  const quizAnswers: Prisma.QuizAnswerCreateManyInput[] = []
  const [weakQuestion1, weakQuestion2, ...otherQuestions] = shuffle(currentQuestions)
  const weakQuestions = [weakQuestion1, weakQuestion2]
  const todayStart = getJstDayStart(now)

  for (const [index, plan] of QUIZ_PLANS.entries()) {
    // 最後の2セッションでは共通の2問を不正解にし、苦手問題が必ず表示されるようにする。
    const forcedWrong = index >= QUIZ_PLANS.length - 2 ? weakQuestions : []
    const otherSelected = shuffle(otherQuestions).slice(0, plan.questionCount - forcedWrong.length)
    const selected = shuffle([...forcedWrong, ...otherSelected])
    const correctIds = new Set(
      shuffle(otherSelected)
        .slice(0, plan.correctCount)
        .map((q) => q.questionId),
    )
    const dayStart = todayStart - plan.daysAgo * DAY_MS
    const completedAt = new Date(plan.daysAgo === 0 ? now.getTime() : dayStart + 20 * HOUR_MS)
    // 深夜0時直後に実行しても今日の回答日時が前日や未来にならないようにする。
    const startedAt = new Date(
      Math.max(dayStart, completedAt.getTime() - (plan.questionCount * 35 + 60) * 1000),
    )
    const sessionId = randomUUID()
    const answers = selected.map((q, answerIndex) => {
      const selectedAnswerIndex = selectAnswer(q.answerIndex, correctIds.has(q.questionId))
      return {
        id: randomUUID(),
        sessionId,
        questionId: q.questionId,
        questionRevisionId: q.revisionId,
        order: answerIndex + 1,
        selectedAnswerIndex,
        correctAnswerIndex: q.answerIndex,
        isCorrect: selectedAnswerIndex === q.answerIndex,
        answeredAt: getAnswerTime(startedAt, completedAt, answerIndex, selected.length),
        questionSnapshot: q.questionSnapshot,
      }
    })
    const correctCount = answers.filter((answer) => answer.isCorrect).length
    if (answers.length !== plan.questionCount || correctCount !== plan.correctCount) {
      throw new SeedError('通常クイズの生成件数または採点結果が不正です。')
    }
    sessions.push({
      id: sessionId,
      userId,
      mode: 'normal',
      categoryFilter: 'all',
      questionCount: answers.length,
      correctCount,
      startedAt,
      completedAt,
      createdAt: completedAt,
    })
    quizAnswers.push(...answers)
  }

  const bookmarks: Prisma.BookmarkCreateManyInput[] = [
    ...weakQuestions,
    ...shuffle(otherQuestions).slice(0, BOOKMARK_COUNT - weakQuestions.length),
  ].map((q) => ({ userId, questionId: q.questionId, createdAt: now }))

  const [oldSessions, oldQuizAnswers, oldAttempts, oldTestAnswers, oldBookmarks] =
    await Promise.all([
      db.quizSession.count({ where: { userId } }),
      db.quizAnswer.count({ where: { session: { userId } } }),
      db.confirmationTestAttempt.count({ where: { userId } }),
      db.confirmationTestAnswer.count({ where: { attempt: { userId } } }),
      db.bookmark.count({ where: { userId } }),
    ])
  return {
    newWeeks,
    newWeekQuestions,
    attempts,
    testAnswers,
    sessions,
    quizAnswers,
    bookmarks,
    reusedWeekCount: existingWeeks.length,
    oldCounts: { oldSessions, oldQuizAnswers, oldAttempts, oldTestAnswers, oldBookmarks },
  }
}

type SeedPlan = Awaited<ReturnType<typeof buildPlan>>

const printPlan = (plan: SeedPlan): void => {
  console.log('対象ユーザーの削除件数（回答はCASCADEで削除）:')
  console.log(
    `  通常クイズ: ${plan.oldCounts.oldSessions}回 / ${plan.oldCounts.oldQuizAnswers}回答`,
  )
  console.log(
    `  確認テスト: ${plan.oldCounts.oldAttempts}回 / ${plan.oldCounts.oldTestAnswers}回答（今週の受験状態も対象）`,
  )
  console.log(`  ブックマーク: ${plan.oldCounts.oldBookmarks}件`)
  console.log('生成件数:')
  console.log(`  通常クイズ: ${plan.sessions.length}回 / ${plan.quizAnswers.length}回答`)
  console.log(`  確認テスト: ${plan.attempts.length}回 / ${plan.testAnswers.length}回答`)
  console.log(`  ブックマーク: ${plan.bookmarks.length}件`)
  console.log(`  共通週マスター: 新規 ${plan.newWeeks.length}週 / 再利用 ${plan.reusedWeekCount}週`)
  console.log('  認証ユーザー・profiles・問題マスター・他ユーザーの既存データは削除しません。')
}

const replaceData = async (db: Db, userId: string, plan: SeedPlan): Promise<void> => {
  // 新規週マスターと問題セットも同じtransactionに含め、失敗時の部分反映を防ぐ。
  if (plan.newWeeks.length > 0) {
    await db.confirmationTestWeek.createMany({ data: plan.newWeeks })
    await db.confirmationTestQuestion.createMany({ data: plan.newWeekQuestions })
  }

  // 親レコードの所有者条件と既存FKのON DELETE CASCADEを利用する。
  await db.quizSession.deleteMany({ where: { userId } })
  await db.confirmationTestAttempt.deleteMany({ where: { userId } })
  await db.bookmark.deleteMany({ where: { userId } })

  await db.quizSession.createMany({ data: plan.sessions })
  await db.quizAnswer.createMany({ data: plan.quizAnswers })
  await db.confirmationTestAttempt.createMany({ data: plan.attempts })
  await db.confirmationTestAnswer.createMany({ data: plan.testAnswers })
  await db.bookmark.createMany({ data: plan.bookmarks })
}

const runSeed = async (prisma: PrismaClient, userId: string, now: Date): Promise<SeedPlan> => {
  // 週マスターの並行作成や同一ユーザーへの更新競合を考慮し、必要な場合だけ再試行する。
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const plan = await buildPlan(tx, userId, now)
          await replaceData(tx, userId, plan)
          return plan
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 10_000,
          timeout: 60_000,
        },
      )
    } catch (error) {
      const retryable =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      if (!retryable || attempt === 2) throw error
    }
  }
  throw new SeedError('トランザクションの再試行回数を超えました。')
}

const main = async (): Promise<void> => {
  const { values } = parseArgs({
    options: {
      'user-id': { type: 'string' },
      execute: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
    allowPositionals: false,
  })
  if (values.help) {
    console.log('npm run db:seed-demo-data -- --user-id=<UUID> [--execute]')
    console.log(
      `実際に置換する場合は --execute と ${CONFIRMATION_ENV}=<同じUUID> の両方が必要です。`,
    )
    return
  }
  if (!isUuid(values['user-id']))
    throw new SeedError('--user-id に有効なユーザーUUIDを指定してください。')
  const userId = values['user-id'].toLowerCase()
  const shouldExecute = values.execute === true
  if (shouldExecute && process.env[CONFIRMATION_ENV]?.toLowerCase() !== userId) {
    throw new SeedError(
      `--execute を使う場合は ${CONFIRMATION_ENV} に同じ対象UUIDを指定してください。`,
    )
  }
  const connectionString = process.env.DIRECT_DATABASE_URL
  if (!connectionString) throw new SeedError('DIRECT_DATABASE_URLが設定されていません。')

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  const now = new Date()
  try {
    const plan = shouldExecute
      ? await runSeed(prisma, userId, now)
      : await buildPlan(prisma, userId, now)
    printPlan(plan)
    console.log(
      shouldExecute
        ? '対象ユーザーのデモデータを再生成しました。'
        : 'dry-run: DBへの書き込みは行っていません。',
    )
  } finally {
    await prisma.$disconnect()
  }
}

void main().catch((error: unknown) => {
  // DB接続文字列などを含み得る未知の例外メッセージは出力しない。
  console.error('デモデータの生成に失敗しました。')
  if (error instanceof SeedError) console.error(error.message)
  else if (error instanceof Prisma.PrismaClientKnownRequestError)
    console.error(`Prisma error: ${error.code}`)
  else if (error instanceof Error) console.error(error.name)
  process.exitCode = 1
})
