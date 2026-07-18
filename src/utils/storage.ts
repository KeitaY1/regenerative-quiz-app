/**
 * localStorageの読み書きを安全に行うための薄いラッパー。
 * コンポーネントから直接localStorageを触らず、service/store経由で使います。
 */
export const readJsonStorage = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch (error) {
    console.warn(`[storage] Failed to read ${key}. Reset to fallback.`, error)
    return fallback
  }
}

export const writeJsonStorage = <T>(key: string, value: T): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn(`[storage] Failed to write ${key}.`, error)
  }
}

export const removeStorage = (key: string): void => {
  try {
    localStorage.removeItem(key)
  } catch (error) {
    console.warn(`[storage] Failed to remove ${key}.`, error)
  }
}
