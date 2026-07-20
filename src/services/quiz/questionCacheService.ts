import type { PersistedQuestion } from '@/types/persistence'
import { isPersistedQuestion } from '@/types/persistence'

const DATABASE_NAME = 'regenerative-quiz-question-cache'

const DATABASE_VERSION = 1

const QUESTION_STORE = 'questions'

const META_STORE = 'meta'

const CATALOG_VERSION_KEY = 'catalog-version'

const openDatabase = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(QUESTION_STORE)) {
        database.createObjectStore(QUESTION_STORE, {
          keyPath: 'id',
        })
      }

      if (!database.objectStoreNames.contains(META_STORE)) {
        database.createObjectStore(META_STORE)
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

      // IndexedDBは旧バージョンの値も保持し得るため、境界で検証して不正なキャッシュを捨てます。
      return Array.isArray(questions) ? questions.filter(isPersistedQuestion) : []
    } finally {
      database.close()
    }
  },

  async replaceQuestions(questions: PersistedQuestion[], catalogVersion: string): Promise<void> {
    const database = await openDatabase()

    try {
      const transaction = database.transaction([QUESTION_STORE, META_STORE], 'readwrite')

      const questionStore = transaction.objectStore(QUESTION_STORE)

      questionStore.clear()

      questions.forEach((question) => {
        questionStore.put(question)
      })

      transaction.objectStore(META_STORE).put(catalogVersion, CATALOG_VERSION_KEY)

      await waitForTransaction(transaction)
    } finally {
      database.close()
    }
  },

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
