/*
 * Netlify FunctionsからSupabase PostgreSQLへ接続するPrisma Clientを共有する。
 * DBアクセス経路をこのクライアントへ集約し、Functionの再利用時は接続プールも使い回す。
 */
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../../generated/prisma/client'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URLが設定されていません。')
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
}

// サーバーレス環境で同時接続を増やしすぎないよう、1インスタンスあたり1接続に制限する。
const createPrismaClient = (): PrismaClient => {
  const adapter = new PrismaPg({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 10_000,
  })

  return new PrismaClient({
    adapter,
  })
}

// warm invocationや開発時の再評価でPrisma Clientを重複生成しない。
export const prisma = globalForPrisma.prisma ?? createPrismaClient()

globalForPrisma.prisma = prisma
