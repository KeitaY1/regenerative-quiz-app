/*
 * 細胞培養スタディのアプリデータだけを初期化する管理用CLI。
 * Supabase Authとpublic.profilesは利用者情報なので、削除対象へ含めない。
 */
import { config } from 'dotenv'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'

config({ path: '.env.local' })

const EXECUTE_FLAG = '--execute'
const CONFIRMATION_ENV_NAME = 'QUIZ_DATA_RESET_CONFIRMATION'
const REQUIRED_CONFIRMATION = 'RESET_CELL_CULTURE_QUIZ_DATA'

const CATEGORY_DEFINITIONS = [
  {
    code: 'cell_basics',
    label: '細胞の基礎',
    description: '細胞の種類、増殖、細胞死などの基礎を学びます。',
    sortOrder: 1,
  },
  {
    code: 'culture_environment',
    label: '培養環境',
    description: '培地、温度、pH、CO₂などの培養条件を学びます。',
    sortOrder: 2,
  },
  {
    code: 'basic_operations',
    label: '基本操作',
    description: '播種、継代、培地交換、凍結保存などを学びます。',
    sortOrder: 3,
  },
  {
    code: 'state_evaluation',
    label: '状態評価',
    description: '細胞密度、形態、生存率、増殖状態などを学びます。',
    sortOrder: 4,
  },
  {
    code: 'troubleshooting',
    label: 'トラブル対応',
    description: '増殖不良、接着不良、コンタミなどの原因と対応を学びます。',
    sortOrder: 5,
  },
] as const

const createPrismaClient = (): PrismaClient => {
  const connectionString = process.env.DIRECT_DATABASE_URL

  if (!connectionString) {
    throw new Error('DIRECT_DATABASE_URLが設定されていません。')
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
}

const main = async (): Promise<void> => {
  const shouldExecute = process.argv.includes(EXECUTE_FLAG)

  if (shouldExecute && process.env[CONFIRMATION_ENV_NAME] !== REQUIRED_CONFIRMATION) {
    throw new Error(
      `${EXECUTE_FLAG}を使う場合は、${CONFIRMATION_ENV_NAME}=${REQUIRED_CONFIRMATION} を設定してください。`,
    )
  }

  const prisma = createPrismaClient()

  try {
    const counts = await Promise.all([
      prisma.profile.count(),
      prisma.quizSession.count(),
      prisma.quizAnswer.count(),
      prisma.bookmark.count(),
      prisma.confirmationTestWeek.count(),
      prisma.confirmationTestQuestion.count(),
      prisma.confirmationTestAttempt.count(),
      prisma.confirmationTestAnswer.count(),
      prisma.question.count(),
      prisma.questionRevision.count(),
      prisma.questionCategory.count(),
      prisma.questionCatalogMeta.count(),
    ])

    const [
      profileCount,
      quizSessionCount,
      quizAnswerCount,
      bookmarkCount,
      confirmationTestWeekCount,
      confirmationTestQuestionCount,
      confirmationTestAttemptCount,
      confirmationTestAnswerCount,
      questionCount,
      questionRevisionCount,
      questionCategoryCount,
      questionCatalogMetaCount,
    ] = counts

    console.log('維持対象:')
    console.log(`  profiles: ${profileCount}件（削除しません）`)
    console.log('削除予定:')
    console.log(`  quiz_sessions: ${quizSessionCount}件`)
    console.log(`  quiz_answers: ${quizAnswerCount}件`)
    console.log(`  bookmarks: ${bookmarkCount}件`)
    console.log(`  confirmation_test_weeks: ${confirmationTestWeekCount}件`)
    console.log(`  confirmation_test_questions: ${confirmationTestQuestionCount}件`)
    console.log(`  confirmation_test_attempts: ${confirmationTestAttemptCount}件`)
    console.log(`  confirmation_test_answers: ${confirmationTestAnswerCount}件`)
    console.log(`  questions: ${questionCount}件`)
    console.log(`  question_revisions: ${questionRevisionCount}件`)
    console.log(`  question_categories: ${questionCategoryCount}件`)
    console.log(`  question_catalog_meta: ${questionCatalogMetaCount}件`)

    if (!shouldExecute) {
      console.log(
        `確認のみで終了しました。削除する場合は${EXECUTE_FLAG}と確認用環境変数が必要です。`,
      )
      return
    }

    // 削除と初期マスタ再作成を同じtransactionに入れ、空の途中状態を残さない。
    await prisma.$transaction(async (tx) => {
      await tx.quizAnswer.deleteMany()
      await tx.bookmark.deleteMany()
      await tx.quizSession.deleteMany()
      // 週マスターのCASCADEでAttempt・途中回答・固定問題を先に削除し、revisionの外部キー制約を満たす。
      await tx.confirmationTestWeek.deleteMany()

      // current revisionの循環参照を先に解除し、対象外テーブルへのCASCADEを避ける。
      await tx.question.updateMany({
        data: {
          currentRevisionId: null,
        },
      })
      await tx.questionRevision.deleteMany()
      await tx.question.deleteMany()
      await tx.questionCategory.deleteMany()
      await tx.questionCatalogMeta.deleteMany()

      await tx.questionCategory.createMany({
        data: CATEGORY_DEFINITIONS.map((category) => ({ ...category })),
      })
      await tx.questionCatalogMeta.create({
        data: {
          id: 1,
          version: 1,
        },
      })
    })

    console.log('クイズ関連データを初期化し、5カテゴリとカタログ初期値を再作成しました。')
  } finally {
    await prisma.$disconnect()
  }
}

void main().catch((error: unknown) => {
  console.error('クイズ関連データの初期化に失敗しました。')
  console.error(error instanceof Error ? error.message : '不明なエラーです。')
  process.exitCode = 1
})
