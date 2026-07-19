import { config } from 'dotenv'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  Difficulty,
  Prisma,
  PrismaClient,
} from '../generated/prisma/client'

config({
  path: '.env.local',
})

type QuizTheme =
  | 'basic'
  | 'stem_cell'
  | 'ips'
  | 'immune'
  | 'cell_culture'

type SourceQuestion = {
  id: number
  theme: QuizTheme
  difficulty:
    | 'beginner'
    | 'intermediate'
    | 'advanced'
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  wrongChoiceExplanation?: Record<
    string,
    string
  >
}

const THEME_DEFINITIONS: Record<
  QuizTheme,
  {
    label: string
    description: string
    sortOrder: number
  }
> = {
  basic: {
    label: '再生医療の基礎',
    description:
      '再生医療の定義、目的、実用例を学びます。',
    sortOrder: 1,
  },
  cell_culture: {
    label: '細胞培養',
    description:
      '培地、継代、コンタミ、培養条件を学びます。',
    sortOrder: 2,
  },
  stem_cell: {
    label: '幹細胞',
    description:
      '幹細胞の性質、分化、自己複製を学びます。',
    sortOrder: 3,
  },
  ips: {
    label: 'iPS細胞',
    description:
      'iPS細胞の作製、特徴、安全性を学びます。',
    sortOrder: 4,
  },
  immune: {
    label: '免疫・炎症',
    description:
      '免疫反応、炎症、サイトカインを学びます。',
    sortOrder: 5,
  },
}

const DIFFICULTY_MAP: Record<
  SourceQuestion['difficulty'],
  Difficulty
> = {
  beginner: Difficulty.beginner,
  intermediate: Difficulty.intermediate,
  advanced: Difficulty.advanced,
}

/**
 * 1トランザクションで処理する問題数です。
 *
 * すべての問題を1つのトランザクションで処理すると、
 * Supabaseとの通信回数が増えてタイムアウトしやすいため、
 * 小さな単位に分割します。
 */
const IMPORT_BATCH_SIZE = 10

const connectionString =
  process.env.DIRECT_DATABASE_URL

if (!connectionString) {
  throw new Error(
    'DIRECT_DATABASE_URLが設定されていません。',
  )
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString,
  }),
})

const isRecord = (
  value: unknown,
): value is Record<string, unknown> => {
  return (
    typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
  )
}

const validateQuestion = (
  value: unknown,
  sourcePath: string,
): SourceQuestion => {
  if (!isRecord(value)) {
    throw new Error(
      `${sourcePath}: 問題データがオブジェクトではありません。`,
    )
  }

  const question =
    value as Partial<SourceQuestion>

  if (
    !Number.isInteger(question.id)
    || Number(question.id) <= 0
  ) {
    throw new Error(
      `${sourcePath}: 問題IDが不正です。`,
    )
  }

  if (
    !question.theme
    || !(
      question.theme
      in THEME_DEFINITIONS
    )
  ) {
    throw new Error(
      `${sourcePath}: 問題ID ${question.id} のテーマが不正です。`,
    )
  }

  if (
    !question.difficulty
    || !(
      question.difficulty
      in DIFFICULTY_MAP
    )
  ) {
    throw new Error(
      `${sourcePath}: 問題ID ${question.id} の難易度が不正です。`,
    )
  }

  if (
    typeof question.question
      !== 'string'
    || !question.question.trim()
  ) {
    throw new Error(
      `${sourcePath}: 問題ID ${question.id} の問題文が不正です。`,
    )
  }

  if (
    !Array.isArray(
      question.choices,
    )
    || question.choices.length !== 4
    || question.choices.some(
      (choice) =>
        typeof choice !== 'string'
        || !choice.trim(),
    )
  ) {
    throw new Error(
      `${sourcePath}: 問題ID ${question.id} の選択肢が不正です。`,
    )
  }

  if (
    !Number.isInteger(
      question.answerIndex,
    )
    || question.answerIndex! < 0
    || question.answerIndex! > 3
  ) {
    throw new Error(
      `${sourcePath}: 問題ID ${question.id} の正解番号が不正です。`,
    )
  }

  if (
    typeof question.explanation
      !== 'string'
    || !question.explanation.trim()
  ) {
    throw new Error(
      `${sourcePath}: 問題ID ${question.id} の解説が不正です。`,
    )
  }

  if (
    question.wrongChoiceExplanation
      !== undefined
  ) {
    if (
      !isRecord(
        question.wrongChoiceExplanation,
      )
    ) {
      throw new Error(
        `${sourcePath}: 問題ID ${question.id} の誤答解説が不正です。`,
      )
    }

    const hasInvalidValue =
      Object.values(
        question.wrongChoiceExplanation,
      ).some(
        (explanation) =>
          typeof explanation
            !== 'string',
      )

    if (hasInvalidValue) {
      throw new Error(
        `${sourcePath}: 問題ID ${question.id} の誤答解説には文字列を指定してください。`,
      )
    }
  }

  return question as SourceQuestion
}

const readQuestionFiles = async (
  directory: string,
): Promise<SourceQuestion[]> => {
  const entries = (
    await readdir(directory, {
      withFileTypes: true,
    })
  ).sort((first, second) =>
    first.name.localeCompare(
      second.name,
      'ja',
    ),
  )

  const questions:
    SourceQuestion[] = []

  for (const entry of entries) {
    const fullPath =
      path.join(
        directory,
        entry.name,
      )

    if (entry.isDirectory()) {
      const nestedQuestions =
        await readQuestionFiles(
          fullPath,
        )

      questions.push(
        ...nestedQuestions,
      )

      continue
    }

    if (
      !entry.name.endsWith(
        '.json',
      )
    ) {
      continue
    }

    const fileContent =
      await readFile(
        fullPath,
        'utf8',
      )

    const parsed =
      JSON.parse(
        fileContent,
      ) as unknown

    if (!Array.isArray(parsed)) {
      throw new Error(
        `${fullPath}: JSONの最上位は配列である必要があります。`,
      )
    }

    const validatedQuestions =
      parsed.map((item) =>
        validateQuestion(
          item,
          fullPath,
        ),
      )

    questions.push(
      ...validatedQuestions,
    )
  }

  return questions
}

const normalizeWrongExplanations = (
  value:
    SourceQuestion[
      'wrongChoiceExplanation'
    ],
): Record<string, string> => {
  return value ?? {}
}

const createContentHash = (
  question: SourceQuestion,
): string => {
  const canonical =
    JSON.stringify({
      theme:
        question.theme,
      difficulty:
        question.difficulty,
      question:
        question.question,
      choices:
        question.choices,
      answerIndex:
        question.answerIndex,
      explanation:
        question.explanation,
      wrongChoiceExplanation:
        normalizeWrongExplanations(
          question
            .wrongChoiceExplanation,
        ),
    })

  return createHash('sha256')
    .update(canonical)
    .digest('hex')
}

const createRevisionHash = (
  revision: {
    themeCode: string
    difficulty: Difficulty
    questionText: string
    choices: Prisma.JsonValue
    correctAnswerIndex: number
    explanation: string
    wrongChoiceExplanations:
      Prisma.JsonValue
  },
): string => {
  const canonical =
    JSON.stringify({
      theme:
        revision.themeCode,
      difficulty:
        revision.difficulty,
      question:
        revision.questionText,
      choices:
        revision.choices,
      answerIndex:
        revision
          .correctAnswerIndex,
      explanation:
        revision.explanation,
      wrongChoiceExplanation:
        revision
          .wrongChoiceExplanations,
    })

  return createHash('sha256')
    .update(canonical)
    .digest('hex')
}

const splitIntoBatches = <T>(
  items: T[],
  batchSize: number,
): T[][] => {
  if (batchSize <= 0) {
    throw new Error(
      'バッチサイズは1以上である必要があります。',
    )
  }

  const batches: T[][] = []

  for (
    let index = 0;
    index < items.length;
    index += batchSize
  ) {
    batches.push(
      items.slice(
        index,
        index + batchSize,
      ),
    )
  }

  return batches
}

const importThemes =
  async (): Promise<void> => {
    await prisma.$transaction(
      async (tx) => {
        const themeEntries =
          Object.entries(
            THEME_DEFINITIONS,
          ) as Array<
            [
              QuizTheme,
              (typeof THEME_DEFINITIONS)[QuizTheme],
            ]
          >

        for (
          const [
            themeCode,
            definition,
          ]
          of themeEntries
        ) {
          await tx.questionTheme
            .upsert({
              where: {
                code: themeCode,
              },
              update: {
                label:
                  definition.label,
                description:
                  definition
                    .description,
                sortOrder:
                  definition
                    .sortOrder,
                isActive: true,
              },
              create: {
                code:
                  themeCode,
                label:
                  definition.label,
                description:
                  definition
                    .description,
                sortOrder:
                  definition
                    .sortOrder,
                isActive: true,
              },
            })
        }
      },
      {
        maxWait: 10_000,
        timeout: 30_000,
      },
    )
  }

const importQuestionBatch =
  async (
    questions:
      SourceQuestion[],
  ): Promise<number> => {
    return prisma.$transaction(
      async (tx) => {
        let batchChangedCount = 0

        for (
          const source
          of questions
        ) {
          const existing =
            await tx.question
              .findUnique({
                where: {
                  id: source.id,
                },
                include: {
                  currentRevision:
                    true,
                },
              })

          const sourceHash =
            createContentHash(
              source,
            )

          const currentHash =
            existing
              ?.currentRevision
              ? createRevisionHash(
                  existing
                    .currentRevision,
                )
              : null

          /*
           * DB上の現在のrevisionとJSONの内容が同じ場合は、
           * 新しいrevisionを作成しません。
           */
          if (
            existing
              ?.currentRevision
            && currentHash
              === sourceHash
          ) {
            /*
             * 内容は同じでも、問題がdraftやarchivedなら
             * publishedへ戻します。
             */
            if (
              existing.status
              !== 'published'
            ) {
              await tx.question
                .update({
                  where: {
                    id: source.id,
                  },
                  data: {
                    status:
                      'published',
                  },
                })

              batchChangedCount += 1
            }

            continue
          }

          /*
           * 問題本体が未登録なら作成します。
           * 登録済みなら、その問題行自体は変更しません。
           */
          await tx.question.upsert({
            where: {
              id: source.id,
            },
            update: {},
            create: {
              id: source.id,
              status: 'draft',
            },
          })

          /*
           * 次のrevision番号を決定します。
           */
          const latestRevision =
            await tx
              .questionRevision
              .findFirst({
                where: {
                  questionId:
                    source.id,
                },
                orderBy: {
                  revisionNumber:
                    'desc',
                },
                select: {
                  revisionNumber:
                    true,
                },
              })

          /*
           * 新しいrevisionを作成します。
           */
          const revision =
            await tx
              .questionRevision
              .create({
                data: {
                  questionId:
                    source.id,
                  revisionNumber:
                    (
                      latestRevision
                        ?.revisionNumber
                      ?? 0
                    ) + 1,
                  themeCode:
                    source.theme,
                  difficulty:
                    DIFFICULTY_MAP[
                      source
                        .difficulty
                    ],
                  questionText:
                    source.question,
                  choices:
                    source.choices,
                  correctAnswerIndex:
                    source.answerIndex,
                  explanation:
                    source
                      .explanation,
                  wrongChoiceExplanations:
                    normalizeWrongExplanations(
                      source
                        .wrongChoiceExplanation,
                    ),
                },
              })

          /*
           * 作成したrevisionを現在の公開revisionとして設定します。
           */
          await tx.question.update({
            where: {
              id: source.id,
            },
            data: {
              status:
                'published',
              currentRevisionId:
                revision.id,
            },
          })

          batchChangedCount += 1
        }

        /*
         * 問題が変更されたバッチだけ、
         * カタログバージョンを更新します。
         *
         * 問題更新とversion更新を同じトランザクションにすることで、
         * IndexedDBキャッシュとの不整合を防ぎます。
         */
        if (
          batchChangedCount > 0
        ) {
          await tx
            .questionCatalogMeta
            .upsert({
              where: {
                id: 1,
              },
              update: {
                version: {
                  increment: 1,
                },
              },
              create: {
                id: 1,
                version: 1,
              },
            })
        }

        return batchChangedCount
      },
      {
        maxWait: 10_000,
        timeout: 60_000,
      },
    )
  }

const main =
  async (): Promise<void> => {
    const sourceDirectory =
      process.argv[2]

    if (!sourceDirectory) {
      throw new Error(
        '使用方法: npx tsx scripts/import-questions.ts public/data/questions',
      )
    }

    const questions =
      await readQuestionFiles(
        sourceDirectory,
      )

    if (
      questions.length === 0
    ) {
      throw new Error(
        'インポート対象の問題がありません。',
      )
    }

    const duplicatedIds =
      questions
        .map(
          (question) =>
            question.id,
        )
        .filter(
          (
            id,
            index,
            ids,
          ) =>
            ids.indexOf(id)
            !== index,
        )

    if (
      duplicatedIds.length > 0
    ) {
      const uniqueDuplicatedIds =
        [
          ...new Set(
            duplicatedIds,
          ),
        ]

      throw new Error(
        `問題IDが重複しています: ${uniqueDuplicatedIds.join(', ')}`,
      )
    }

    /*
     * 問題ID順に並べて処理することで、
     * 実行順を毎回一定にします。
     */
    const sortedQuestions = [
      ...questions,
    ].sort(
      (first, second) =>
        first.id - second.id,
    )

    console.log(
      `問題 ${sortedQuestions.length} 件を読み込みました。`,
    )

    console.log(
      'テーマ情報を登録しています。',
    )

    await importThemes()

    const batches =
      splitIntoBatches(
        sortedQuestions,
        IMPORT_BATCH_SIZE,
      )

    let changedCount = 0

    for (
      const [
        index,
        batch,
      ]
      of batches.entries()
    ) {
      const firstQuestionId =
        batch[0]?.id

      const lastQuestionId =
        batch[
          batch.length - 1
        ]?.id

      console.log(
        '問題を登録しています: '
          + `${index + 1}/${batches.length} `
          + `(${batch.length}件、`
          + `ID ${firstQuestionId}～${lastQuestionId})`,
      )

      const batchChangedCount =
        await importQuestionBatch(
          batch,
        )

      changedCount +=
        batchChangedCount

      console.log(
        `  → ${batchChangedCount} 件を追加・更新しました。`,
      )
    }

    console.log(
      `問題 ${sortedQuestions.length} 件を確認し、`
        + `${changedCount} 件を追加・更新しました。`,
    )
  }

main()
  .catch((error) => {
    console.error(
      '問題のインポートに失敗しました。',
    )
    console.error(error)

    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
  