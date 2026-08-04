/*
 * ブラウザのPerformance Timelineへ、今回の待ち時間分析に必要な区間だけを記録する。
 * 本番利用者の処理やログ量へ影響させないため、Viteの開発環境でのみ有効化する。
 */

let measurementSequence = 0

const canMeasurePerformance = (): boolean => {
  return import.meta.env.DEV && typeof performance !== 'undefined'
}

const createMarkNames = (measurementName: string) => {
  measurementSequence += 1

  const measurementId = `${measurementName}.${measurementSequence}`

  return {
    startMark: `${measurementId}.start`,
    endMark: `${measurementId}.end`,
  }
}

const finishMeasurement = (
  measurementName: string,
  startMark: string,
  endMark: string,
): void => {
  try {
    performance.mark(endMark)
    performance.clearMeasures(measurementName)
    performance.measure(measurementName, startMark, endMark)
  } catch {
    // 計測不能でも、クイズや保存の本体処理は失敗させない。
  } finally {
    try {
      performance.clearMarks(startMark)
      performance.clearMarks(endMark)
    } catch {
      // Performance API実装差による後片付けの失敗も、本体処理へ伝播させない。
    }
  }
}

export const measureAsync = async <T>(
  measurementName: string,
  operation: () => Promise<T>,
): Promise<T> => {
  if (!canMeasurePerformance()) {
    return operation()
  }

  const { startMark, endMark } = createMarkNames(measurementName)

  try {
    performance.mark(startMark)
  } catch {
    return operation()
  }

  try {
    return await operation()
  } finally {
    finishMeasurement(measurementName, startMark, endMark)
  }
}

export const measureSync = <T>(
  measurementName: string,
  operation: () => T,
): T => {
  if (!canMeasurePerformance()) {
    return operation()
  }

  const { startMark, endMark } = createMarkNames(measurementName)

  try {
    performance.mark(startMark)
  } catch {
    return operation()
  }

  try {
    return operation()
  } finally {
    finishMeasurement(measurementName, startMark, endMark)
  }
}
