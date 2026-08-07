/*
 * 現在公開中の問題一覧とカタログversionをIndexedDBへ保存するService。
 * DB接続やtransactionをこの層へ閉じ込め、Repositoryはキャッシュ方針だけを判断する。
 */
import type { PersistedQuestion } from '@/types/persistence'

const DATABASE_NAME = 'cell-culture-quiz-question-cache'
const LEGACY_DATABASE_NAME = 'regenerative-quiz-question-cache'

// IndexedDB自体のschema version。問題カタログのversionとは別の値として管理する。
const DATABASE_VERSION = 3

const QUESTION_STORE = 'questions'

const META_STORE = 'meta'

// meta store内で、問題一覧と対応するサーバーカタログversionを保存するキー。
const CATALOG_VERSION_KEY = 'catalog-version'

let legacyCleanupPromise: Promise<void> | null = null

const discardLegacyDatabase = (): Promise<void> => {
  if (legacyCleanupPromise) {
    return legacyCleanupPromise
  }

  // DB名を分離したうえで旧DBも削除し、旧分類・廃止済み項目を含む問題を再利用しない。
  legacyCleanupPromise = new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(LEGACY_DATABASE_NAME)

    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })

  return legacyCleanupPromise
}

/** IndexedDBを開き、初回またはschema更新時に必要なobject storeを作成する。 */
const openDatabase = async (): Promise<IDBDatabase> => {
  await discardLegacyDatabase()

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    request.onupgradeneeded = (event) => {
      const database = request.result

      if (!database.objectStoreNames.contains(QUESTION_STORE)) {
        database.createObjectStore(QUESTION_STORE, {
          keyPath: 'id',
        })
      }

      if (!database.objectStoreNames.contains(META_STORE)) {
        database.createObjectStore(META_STORE)
      }

      if (event.oldVersion < 3) {
        // sourceIdまたはkeyTermsを持たない旧キャッシュとversionを同時に破棄し、
        // カタログversionが同じ場合でも必ず新しい問題形式を取得し直す。
        request.transaction?.objectStore(QUESTION_STORE).clear()
        request.transaction?.objectStore(META_STORE).clear()
      }
    }

    request.onsuccess = () => {
      resolve(request.result)
    }

    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDBを開けませんでした。'))
    }
  })
}

// IndexedDBのイベント形式をasync/awaitで扱えるPromiseへ変換する。
const requestToPromise = <T>(request: IDBRequest<T>): Promise<T> => {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result)
    }

    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDBの操作に失敗しました。'))
    }
  })
}

// put要求の発行だけで成功扱いにせず、transaction全体の確定または中断を待つ。
const waitForTransaction = (transaction: IDBTransaction): Promise<void> => {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()

    transaction.onerror = () => {
      reject(transaction.error ?? new Error('IndexedDBの更新に失敗しました。'))
    }

    transaction.onabort = () => {
      reject(transaction.error ?? new Error('IndexedDBの更新が中断されました。'))
    }
  })
}

export const questionCacheService = {
  /** versionと問題一覧を1回のDB接続・transactionで読み出す。 */
  async getSnapshot(): Promise<{
    catalogVersion: string | null
    questions: PersistedQuestion[]
  }> {
    const database = await openDatabase()

    try {
      const transaction = database.transaction([QUESTION_STORE, META_STORE], 'readonly')
      const catalogVersionRequest = transaction.objectStore(META_STORE).get(CATALOG_VERSION_KEY)
      const questionsRequest = transaction.objectStore(QUESTION_STORE).getAll()
      const [catalogVersion, questions] = await Promise.all([
        requestToPromise(catalogVersionRequest),
        requestToPromise(questionsRequest),
      ])

      return {
        catalogVersion: typeof catalogVersion === 'string' ? catalogVersion : null,
        // IndexedDBは外部入力なので、取得後の問題構造はquestionServiceでも検証する。
        questions: questions as PersistedQuestion[],
      }
    } finally {
      database.close()
    }
  },

  // nullは未保存・型不一致を表し、Repositoryにサーバー取得を判断させる。
  async getCatalogVersion(): Promise<string | null> {
    const database = await openDatabase()

    try {
      const transaction = database.transaction(META_STORE, 'readonly')

      const value = await requestToPromise(
        transaction.objectStore(META_STORE).get(CATALOG_VERSION_KEY),
      )

      return typeof value === 'string' ? value : null
    } finally {
      database.close()
    }
  },

  async getQuestions(): Promise<PersistedQuestion[]> {
    const database = await openDatabase()

    try {
      const transaction = database.transaction(QUESTION_STORE, 'readonly')

      const questions = await requestToPromise(transaction.objectStore(QUESTION_STORE).getAll())

      // IndexedDBは外部入力なので、取得後の問題構造はquestionServiceでも検証する。
      return questions as PersistedQuestion[]
    } finally {
      database.close()
    }
  },

  /** 問題一覧と対応versionを、1つのtransactionで丸ごと置き換える。 */
  async replaceQuestions(questions: PersistedQuestion[], catalogVersion: string): Promise<void> {
    const database = await openDatabase()

    try {
      const transaction = database.transaction([QUESTION_STORE, META_STORE], 'readwrite')

      const questionStore = transaction.objectStore(QUESTION_STORE)

      // 古い問題を残さず、versionが示すカタログ内容とStore全体を一致させる。
      questionStore.clear()

      questions.forEach((question) => {
        questionStore.put(question)
      })

      transaction.objectStore(META_STORE).put(catalogVersion, CATALOG_VERSION_KEY)

      // 問題とversionを同時に確定し、途中状態を次回起動時に再利用しない。
      await waitForTransaction(transaction)
    } finally {
      database.close()
    }
  },

  // キャッシュ破損時などに、問題とversionを同時に破棄できる操作。
  async clear(): Promise<void> {
    const database = await openDatabase()

    try {
      const transaction = database.transaction([QUESTION_STORE, META_STORE], 'readwrite')

      transaction.objectStore(QUESTION_STORE).clear()

      transaction.objectStore(META_STORE).clear()

      await waitForTransaction(transaction)
    } finally {
      database.close()
    }
  },
}
