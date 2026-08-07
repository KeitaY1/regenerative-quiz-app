/*
 * 指定ディレクトリ配下の問題JSONを検証し、カテゴリ・問題・revisionをPrisma経由で取り込むCLI。
 * 内容が変わった問題だけ新しいrevisionへ進め、短いバッチ単位でカタログversionも更新する。
 */

import { config } from 'dotenv'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import { Prisma, PrismaClient } from '../generated/prisma/client'
import { type SourceKeyTerm, validateSourceKeyTerms } from './questionKeyTerms'

config({ path: '.env.local' })

type QuestionCategory =
  | 'cell_basics'
  | 'culture_environment'
  | 'basic_operations'
  | 'state_evaluation'
  | 'troubleshooting'

type QuestionType =
  | 'term_identification'
  | 'definition_selection'
  | 'reason_understanding'
  | 'condition_judgment'
  | 'result_prediction'

type SourceQuestion = {
  id: number
  category: QuestionCategory
  questionType: QuestionType
  question: string
  choices: string[]
  answerIndex: number
  explanation: string
  keyTerms: SourceKeyTerm[]
  wrongChoiceExplanation?: Record<string, string>
}

// JSON検証とDBマスタ登録で同じ定義を使い、表記揺れを防ぐ。
const CATEGORY_DEFINITIONS: Record<
  QuestionCategory,
  {
    label: string
    description: string
    sortOrder: number
  }
> = {
  cell_basics: {
    label: '細胞の基礎',
    description: '細胞の種類、増殖、細胞死などの基礎を学びます。',
    sortOrder: 1,
  },
  culture_environment: {
    label: '培養環境',
    description: '培地、温度、pH、CO₂などの培養条件を学びます。',
    sortOrder: 2,
  },
  basic_operations: {
    label: '基本操作',
    description: '播種、継代、培地交換、凍結保存などを学びます。',
    sortOrder: 3,
  },
  state_evaluation: {
    label: '状態評価',
    description: '細胞密度、形態、生存率、増殖状態などを学びます。',
    sortOrder: 4,
  },
  troubleshooting: {
    label: 'トラブル対応',
    description: '増殖不良、接着不良、コンタミなどの原因と対応を学びます。',
    sortOrder: 5,
  },
}

const QUESTION_TYPES: readonly QuestionType[] = [
  'term_identification',
  'definition_selection',
  'reason_understanding',
  'condition_judgment',
  'result_prediction',
]

const CHOICE_LABELS = ['A', 'B', 'C', 'D'] as const
const IMPORT_BATCH_SIZE = 10
const MAX_INT32 = 2_147_483_647

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const getQuestionIdForError = (value: Record<string, unknown>): string => {
  return Number.isInteger(value.id) ? `問題ID ${String(value.id)}` : '問題ID不明'
}

const validateQuestion = (value: unknown, sourcePath: string): SourceQuestion => {
  if (!isRecord(value)) {
    throw new Error(`${sourcePath}: 問題データがオブジェクトではありません。`)
  }

  const questionIdForError = getQuestionIdForError(value)

  // 旧形式を黙って読み替えると分類条件が曖昧になるため、
  // 廃止済みキーは明示的に拒否する。
  if (Object.prototype.hasOwnProperty.call(value, 'theme')) {
    throw new Error(
      `${sourcePath}: ${questionIdForError} に旧themeが含まれています。categoryを使用してください。`,
    )
  }

  if (Object.prototype.hasOwnProperty.call(value, 'difficulty')) {
    throw new Error(`${sourcePath}: ${questionIdForError} に廃止済みdifficultyが含まれています。`)
  }

  if (!Number.isSafeInteger(value.id) || Number(value.id) <= 0 || Number(value.id) > MAX_INT32) {
    throw new Error(`${sourcePath}: 問題IDが不正です。`)
  }

  if (
    typeof value.category !== 'string' ||
    !Object.prototype.hasOwnProperty.call(CATEGORY_DEFINITIONS, value.category)
  ) {
    throw new Error(`${sourcePath}: 問題ID ${String(value.id)} のcategoryが不正です。`)
  }

  if (
    typeof value.questionType !== 'string' ||
    !QUESTION_TYPES.includes(value.questionType as QuestionType)
  ) {
    throw new Error(`${sourcePath}: 問題ID ${String(value.id)} のquestionTypeが不正です。`)
  }

  if (typeof value.question !== 'string' || !value.question.trim()) {
    throw new Error(`${sourcePath}: 問題ID ${String(value.id)} の問題文が不正です。`)
  }

  if (
    !Array.isArray(value.choices) ||
    value.choices.length !== CHOICE_LABELS.length ||
    value.choices.some((choice) => typeof choice !== 'string' || !choice.trim())
  ) {
    throw new Error(
      `${sourcePath}: 問題ID ${String(value.id)} の選択肢は空でない文字列4件が必要です。`,
    )
  }

  if (
    !Number.isInteger(value.answerIndex) ||
    Number(value.answerIndex) < 0 ||
    Number(value.answerIndex) >= value.choices.length
  ) {
    throw new Error(`${sourcePath}: 問題ID ${String(value.id)} のanswerIndexが不正です。`)
  }

  if (typeof value.explanation !== 'string' || !value.explanation.trim()) {
    throw new Error(`${sourcePath}: 問題ID ${String(value.id)} の解説が不正です。`)
  }

  const keyTerms = validateSourceKeyTerms(value.keyTerms, {
    sourcePath,
    category: value.category,
    questionId: Number(value.id),
  })

  let wrongChoiceExplanation: Record<string, string> | undefined

  if (value.wrongChoiceExplanation !== undefined) {
    if (!isRecord(value.wrongChoiceExplanation)) {
      throw new Error(`${sourcePath}: 問題ID ${String(value.id)} の誤答解説が不正です。`)
    }

    const entries = Object.entries(value.wrongChoiceExplanation)

    const hasInvalidEntry = entries.some(([label, explanation]) => {
      return (
        !CHOICE_LABELS.includes(label as (typeof CHOICE_LABELS)[number]) ||
        typeof explanation !== 'string'
      )
    })

    if (hasInvalidEntry) {
      throw new Error(
        `${sourcePath}: 問題ID ${String(value.id)} の誤答解説はA～Dをキーとする文字列で指定してください。`,
      )
    }

    wrongChoiceExplanation = Object.fromEntries(entries) as Record<string, string>
  }

  return {
    id: Number(value.id),
    category: value.category as QuestionCategory,
    questionType: value.questionType as QuestionType,
    question: value.question,
    choices: value.choices as string[],
    answerIndex: Number(value.answerIndex),
    explanation: value.explanation,
    keyTerms,
    ...(wrongChoiceExplanation ? { wrongChoiceExplanation } : {}),
  }
}

/**
 * ディレクトリを再帰的に走査し、
 * .jsonだけをインポート対象として検証する。
 */
const readQuestionFiles = async (directory: string): Promise<SourceQuestion[]> => {
  const entries = (
    await readdir(directory, {
      withFileTypes: true,
    })
  ).sort((first, second) => {
    return first.name.localeCompare(second.name, 'ja')
  })

  const questions: SourceQuestion[] = []

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)

    if (entry.isDirectory()) {
      questions.push(...(await readQuestionFiles(fullPath)))
      continue
    }

    if (!entry.name.endsWith('.json')) {
      continue
    }

    const fileContent = await readFile(fullPath, 'utf8')
    let parsed: unknown

    try {
      parsed = JSON.parse(fileContent) as unknown
    } catch {
      throw new Error(`${fullPath}: JSONを解析できません。`)
    }

    if (!Array.isArray(parsed)) {
      throw new Error(`${fullPath}: JSONの最上位は配列である必要があります。`)
    }

    questions.push(...parsed.map((item) => validateQuestion(item, fullPath)))
  }

  return questions
}

const normalizeWrongExplanations = (
  value: SourceQuestion['wrongChoiceExplanation'],
): Record<string, string> => {
  return value ?? {}
}

const normalizeKeyTermsForHash = (keyTerms: readonly SourceKeyTerm[]): SourceKeyTerm[] => {
  // JSONBではオブジェクトのキー順が保持されないため、比較前にキー順を固定する。
  // 配列順は解説画面の表示順を表すので、そのまま内容の一部として扱う。
  return keyTerms.map((keyTerm) => ({
    term: keyTerm.term,
    ...(keyTerm.reading !== undefined ? { reading: keyTerm.reading } : {}),
    description: keyTerm.description,
  }))
}

const normalizeRevisionKeyTermsForHash = (value: Prisma.JsonValue): unknown => {
  if (!Array.isArray(value)) {
    return value
  }

  return value.map((entry) => {
    if (!isRecord(entry)) {
      return entry
    }

    return {
      term: entry.term,
      ...(entry.reading !== undefined ? { reading: entry.reading } : {}),
      description: entry.description,
    }
  })
}

const createContentHash = (question: SourceQuestion): string => {
  const canonical = JSON.stringify({
    category: question.category,
    questionType: question.questionType,
    question: question.question,
    choices: question.choices,
    answerIndex: question.answerIndex,
    explanation: question.explanation,
    keyTerms: normalizeKeyTermsForHash(question.keyTerms),
    wrongChoiceExplanation: normalizeWrongExplanations(question.wrongChoiceExplanation),
  })

  return createHash('sha256').update(canonical).digest('hex')
}

const createRevisionHash = (revision: {
  categoryCode: string
  questionType: string
  questionText: string
  choices: Prisma.JsonValue
  correctAnswerIndex: number
  explanation: string
  keyTerms: Prisma.JsonValue
  wrongChoiceExplanations: Prisma.JsonValue
}): string => {
  const canonical = JSON.stringify({
    category: revision.categoryCode,
    questionType: revision.questionType,
    question: revision.questionText,
    choices: revision.choices,
    answerIndex: revision.correctAnswerIndex,
    explanation: revision.explanation,
    keyTerms: normalizeRevisionKeyTermsForHash(revision.keyTerms),
    wrongChoiceExplanation: revision.wrongChoiceExplanations,
  })

  return createHash('sha256').update(canonical).digest('hex')
}

const splitIntoBatches = <T>(items: T[], batchSize: number): T[][] => {
  if (batchSize <= 0) {
    throw new Error('バッチサイズは1以上である必要があります。')
  }

  const batches: T[][] = []

  for (let index = 0; index < items.length; index += batchSize) {
    batches.push(items.slice(index, index + batchSize))
  }

  return batches
}

const importCategories = async (prisma: PrismaClient): Promise<void> => {
  await prisma.$transaction(
    async (tx) => {
      const categoryEntries = Object.entries(CATEGORY_DEFINITIONS) as Array<
        [QuestionCategory, (typeof CATEGORY_DEFINITIONS)[QuestionCategory]]
      >

      for (const [categoryCode, definition] of categoryEntries) {
        await tx.questionCategory.upsert({
          where: {
            code: categoryCode,
          },
          update: {
            label: definition.label,
            description: definition.description,
            sortOrder: definition.sortOrder,
            isActive: true,
          },
          create: {
            code: categoryCode,
            label: definition.label,
            description: definition.description,
            sortOrder: definition.sortOrder,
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

const importQuestionBatch = async (
  prisma: PrismaClient,
  questions: SourceQuestion[],
): Promise<number> => {
  return prisma.$transaction(
    async (tx) => {
      let batchChangedCount = 0

      for (const source of questions) {
        const sourceIdentity = {
          sourceCategoryCode: source.category,
          sourceId: source.id,
        }

        const existing = await tx.question.findUnique({
          where: {
            sourceCategoryCode_sourceId: sourceIdentity,
          },
          include: {
            currentRevision: true,
          },
        })

        const currentHash = existing?.currentRevision
          ? createRevisionHash(existing.currentRevision)
          : null

        const sourceHash = createContentHash(source)

        // 内容が同じ場合はrevisionを増やさず、
        // 公開状態だけを必要に応じて戻す。
        if (existing?.currentRevision && currentHash === sourceHash) {
          if (existing.status !== 'published') {
            await tx.question.update({
              where: {
                id: existing.id,
              },
              data: {
                status: 'published',
              },
            })

            batchChangedCount += 1
          }

          continue
        }

        /*
         * JSONのcategory + idを使って問題を特定する。
         *
         * source.idはJSON内のカテゴリ別IDであり、
         * DBのQuestion.idではない。
         *
         * 戻り値のquestion.idが、
         * DB内部で自動採番された主キーとなる。
         */
        const question = await tx.question.upsert({
          where: {
            sourceCategoryCode_sourceId: sourceIdentity,
          },
          update: {},
          create: {
            sourceCategoryCode: source.category,
            sourceId: source.id,
            status: 'draft',
          },
        })

        const latestRevision = await tx.questionRevision.findFirst({
          where: {
            questionId: question.id,
          },
          orderBy: {
            revisionNumber: 'desc',
          },
          select: {
            revisionNumber: true,
          },
        })

        const revision = await tx.questionRevision.create({
          data: {
            // JSONのsource.idではなく、
            // DB内部のQuestion.idを参照する。
            questionId: question.id,
            revisionNumber: (latestRevision?.revisionNumber ?? 0) + 1,
            categoryCode: source.category,
            questionType: source.questionType,
            questionText: source.question,
            choices: source.choices,
            correctAnswerIndex: source.answerIndex,
            explanation: source.explanation,
            keyTerms: source.keyTerms,
            wrongChoiceExplanations: normalizeWrongExplanations(source.wrongChoiceExplanation),
          },
        })

        await tx.question.update({
          where: {
            id: question.id,
          },
          data: {
            status: 'published',
            currentRevisionId: revision.id,
          },
        })

        batchChangedCount += 1
      }

      // 問題とversionを同じtransactionで確定し、
      // IndexedDBとの不整合を防ぐ。
      if (batchChangedCount > 0) {
        await tx.questionCatalogMeta.upsert({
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

const createPrismaClient = (): PrismaClient => {
  const connectionString = process.env.DIRECT_DATABASE_URL

  if (!connectionString) {
    throw new Error('DIRECT_DATABASE_URLが設定されていません。')
  }

  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
    }),
  })
}

const main = async (): Promise<void> => {
  const sourceDirectory = process.argv[2]

  if (!sourceDirectory) {
    throw new Error('使用方法: npx tsx scripts/import-questions.ts public/data/questions')
  }

  const questions = await readQuestionFiles(sourceDirectory)

  // サンプルだけの初期状態ではDB接続も更新も行わず、
  // 正常終了する。
  if (questions.length === 0) {
    console.log('インポート対象の問題JSONは0件です。DBは更新していません。')
    return
  }

  /*
   * JSONのidはカテゴリ内で一意とする。
   *
   * cell_basics:1とculture_environment:1は
   * 別問題なので重複とはみなさない。
   */
  const seenQuestionKeys = new Set<string>()
  const duplicatedQuestionKeys = new Set<string>()

  for (const question of questions) {
    const key = `${question.category}:${question.id}`

    if (seenQuestionKeys.has(key)) {
      duplicatedQuestionKeys.add(key)
    }

    seenQuestionKeys.add(key)
  }

  if (duplicatedQuestionKeys.size > 0) {
    throw new Error(`カテゴリ内で問題IDが重複しています: ${[...duplicatedQuestionKeys].join(', ')}`)
  }

  /*
   * カテゴリの表示順で並べ、
   * 同一カテゴリ内ではJSONのid順に並べる。
   */
  const sortedQuestions = [...questions].sort((first, second) => {
    const categoryDifference =
      CATEGORY_DEFINITIONS[first.category].sortOrder -
      CATEGORY_DEFINITIONS[second.category].sortOrder

    if (categoryDifference !== 0) {
      return categoryDifference
    }

    return first.id - second.id
  })

  const prisma = createPrismaClient()

  try {
    console.log(`問題 ${sortedQuestions.length} 件を読み込みました。`)

    console.log('カテゴリ情報を登録しています。')

    await importCategories(prisma)

    const batches = splitIntoBatches(sortedQuestions, IMPORT_BATCH_SIZE)

    let changedCount = 0

    for (const [index, batch] of batches.entries()) {
      const firstQuestion = batch[0]
      const lastQuestion = batch[batch.length - 1]

      const firstKey = firstQuestion ? `${firstQuestion.category}:${firstQuestion.id}` : '不明'

      const lastKey = lastQuestion ? `${lastQuestion.category}:${lastQuestion.id}` : '不明'

      console.log(
        `問題を登録しています: ${index + 1}/${batches.length} ` +
          `(${batch.length}件、${firstKey}～${lastKey})`,
      )

      const batchChangedCount = await importQuestionBatch(prisma, batch)

      changedCount += batchChangedCount

      console.log(`  → ${batchChangedCount} 件を追加・更新しました。`)
    }

    console.log(
      `問題 ${sortedQuestions.length} 件を確認し、` + `${changedCount} 件を追加・更新しました。`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

void main().catch((error: unknown) => {
  console.error('問題のインポートに失敗しました。')

  console.error(error instanceof Error ? error.message : '不明なエラーです。')

  process.exitCode = 1
})
