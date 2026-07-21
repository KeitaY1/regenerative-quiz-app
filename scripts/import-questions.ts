/*
 * 指定ディレクトリ配下の問題JSONを検証し、テーマ・問題・revisionをPrisma経由で取り込むCLI。
 * 内容が変わった問題だけ新しいrevisionへ進め、短いバッチ単位でカタログversionも更新する。
 */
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

// 手元から実行する管理用スクリプトなので、アプリと同じローカル環境変数を先に読み込む。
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

// JSONで許可するテーマと、DBへ登録する表示情報を同じ対応表で管理する。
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

// CLIは処理終了時に明示的に切断するため、Function共有クライアントとは分けて生成する。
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

/**
 * JSONの1要素をDBへ保存可能な問題か検証する。
 * エラーには読込元パスと、取得できた場合は問題IDを含めて修正箇所を特定しやすくする。
 */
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

  // ID・テーマ・難易度は、DBのキーとenumへ変換できる範囲に限定する。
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

  // 問題文と4つの選択肢は、空文字を含まない表示可能な文字列として検証する。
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

  // 解説類も外部JSON由来なので、任意項目を含め値がすべて文字列か確認する。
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

/** ディレクトリを再帰的に走査し、すべてのJSON配列を検証済み問題へまとめる。 */
const readQuestionFiles = async (
  directory: string,
): Promise<SourceQuestion[]> => {
  // ファイルシステムの列挙順に依存せず、同じ入力を毎回同じ順序で検証する。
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
      // テーマ別などのサブディレクトリも、呼び出し元と同じ検証経路へ通す。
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

    // JSON.parse後はunknownのまま扱い、配列と各要素の構造を順に確認する。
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
  // 省略と空オブジェクトを同じ内容として比較し、不要なrevision追加を避ける。
  return value ?? {}
}

/** 入力JSONのうち問題内容を構成する項目だけを、比較用SHA-256へ変換する。 */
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
  // DB列を入力JSONと同じキー順・形へ揃え、現在revisionとの内容比較を可能にする。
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
  // トランザクション設定ミスを早い段階で検出し、無限ループを防ぐ。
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
    // 問題revisionが参照するテーマを先にupsertし、再実行時は表示情報も同期する。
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
    // バッチ内の問題更新とカタログversion更新を、同じトランザクションで確定する。
    return prisma.$transaction(
      async (tx) => {
        // 新規revision作成またはpublishedへの復帰が発生した問題数。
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

          // 入力と現在revisionを同じ正規形のハッシュにし、変更有無だけを比較する。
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
    // 第1引数はJSONを再帰検索する起点ディレクトリ。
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

    // DB更新前に全ファイルを横断してID重複を検出し、入力の一部だけが保存されるのを防ぐ。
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

    // 問題数が増えても1トランザクションを長時間占有しないよう、固定件数へ分割する。
    const batches =
      splitIntoBatches(
        sortedQuestions,
        IMPORT_BATCH_SIZE,
      )

    let changedCount = 0

    // バッチごとに確定するため、失敗時は完了済み範囲とログ上の位置を対応付けられる。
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
    // 成否にかかわらずCLI用のDB接続を閉じ、Node.jsプロセスを待機させない。
    await prisma.$disconnect()
  })
