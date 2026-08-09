import { QUESTION_CATEGORY_CODES } from '../../../shared/questionCategories'

export const CONFIRMATION_TEST_QUESTION_COUNT = 50
export const CONFIRMATION_TEST_SAMPLING_VERSION = 1

export const CONFIRMATION_TEST_CATEGORIES = QUESTION_CATEGORY_CODES

export const CONFIRMATION_TEST_QUESTION_TYPES = [
  'term_identification',
  'definition_selection',
  'reason_understanding',
  'condition_judgment',
  'result_prediction',
] as const

export type ConfirmationTestCategory = (typeof CONFIRMATION_TEST_CATEGORIES)[number]
export type ConfirmationTestQuestionType = (typeof CONFIRMATION_TEST_QUESTION_TYPES)[number]

export type SamplingCandidate = {
  questionId: number
  revisionId: string
  category: ConfirmationTestCategory
  questionType: ConfirmationTestQuestionType
}

export type SamplingResult<T extends SamplingCandidate> = {
  questions: T[]
  categoryTargets: Record<ConfirmationTestCategory, number>
  questionTypeTargets: Record<ConfirmationTestQuestionType, number>
  samplingVersion: typeof CONFIRMATION_TEST_SAMPLING_VERSION
}

export const isConfirmationTestCategory = (
  value: unknown,
): value is ConfirmationTestCategory => {
  return CONFIRMATION_TEST_CATEGORIES.some((category) => category === value)
}

export const isConfirmationTestQuestionType = (
  value: unknown,
): value is ConfirmationTestQuestionType => {
  return CONFIRMATION_TEST_QUESTION_TYPES.some((questionType) => questionType === value)
}

const hashString = (value: string): number => {
  let hash = 0x811c9dc5

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }

  return hash >>> 0
}

const compareDeterministically = <T extends SamplingCandidate>(weekKey: string) => {
  return (left: T, right: T): number => {
    const leftHash = hashString(`${weekKey}:${left.questionId}:${left.revisionId}`)
    const rightHash = hashString(`${weekKey}:${right.questionId}:${right.revisionId}`)
    return leftHash - rightHash || left.questionId - right.questionId
  }
}

const allocateHamilton = <K extends string>(
  keys: readonly K[],
  weights: Readonly<Record<K, number>>,
  total: number,
): Record<K, number> => {
  const weightTotal = keys.reduce((sum, key) => sum + weights[key], 0)

  if (weightTotal <= 0 || total < 0) {
    throw new Error('配分対象の母数が不足しています。')
  }

  const quotas = keys.map((key) => ({
    key,
    quota: (weights[key] / weightTotal) * total,
  }))
  const allocations = Object.fromEntries(
    quotas.map(({ key, quota }) => [key, Math.floor(quota)]),
  ) as Record<K, number>
  let remaining = total - keys.reduce((sum, key) => sum + allocations[key], 0)

  const remainderOrder = [...quotas].sort(
    (left, right) =>
      right.quota - Math.floor(right.quota) - (left.quota - Math.floor(left.quota)) ||
      keys.indexOf(left.key) - keys.indexOf(right.key),
  )

  for (const { key } of remainderOrder) {
    if (remaining === 0) break
    allocations[key] += 1
    remaining -= 1
  }

  return allocations
}

const createCategoryTargets = (
  activeCategories: readonly ConfirmationTestCategory[],
  candidates: readonly SamplingCandidate[],
): Record<ConfirmationTestCategory, number> => {
  const counts = Object.fromEntries(
    CONFIRMATION_TEST_CATEGORIES.map((category) => [
      category,
      candidates.filter((candidate) => candidate.category === category).length,
    ]),
  ) as Record<ConfirmationTestCategory, number>

  if (activeCategories.some((category) => counts[category] === 0)) {
    throw new Error('確認テストに必要なカテゴリの問題が不足しています。')
  }

  // 母数が小さいカテゴリも最低1問含め、残りを各カテゴリの残余母数で比例配分する。
  const remainingCounts = Object.fromEntries(
    CONFIRMATION_TEST_CATEGORIES.map((category) => [
      category,
      activeCategories.includes(category) ? counts[category] - 1 : 0,
    ]),
  ) as Record<ConfirmationTestCategory, number>
  const remainingAllocations = allocateHamilton(
    activeCategories,
    remainingCounts,
    CONFIRMATION_TEST_QUESTION_COUNT - activeCategories.length,
  )

  return Object.fromEntries(
    CONFIRMATION_TEST_CATEGORIES.map((category) => [
      category,
      activeCategories.includes(category) ? remainingAllocations[category] + 1 : 0,
    ]),
  ) as Record<ConfirmationTestCategory, number>
}

const createQuestionTypeTargets = (
  candidates: readonly SamplingCandidate[],
): Record<ConfirmationTestQuestionType, number> => {
  const populationCounts = Object.fromEntries(
    CONFIRMATION_TEST_QUESTION_TYPES.map((questionType) => [
      questionType,
      candidates.filter((candidate) => candidate.questionType === questionType).length,
    ]),
  ) as Record<ConfirmationTestQuestionType, number>
  const populationTotal = candidates.length
  const activeTypeCount = CONFIRMATION_TEST_QUESTION_TYPES.filter(
    (questionType) => populationCounts[questionType] > 0,
  ).length
  const smoothedWeights = Object.fromEntries(
    CONFIRMATION_TEST_QUESTION_TYPES.map((questionType) => [
      questionType,
      populationCounts[questionType] === 0
        ? 0
        : 0.75 * (populationCounts[questionType] / populationTotal) + 0.25 / activeTypeCount,
    ]),
  ) as Record<ConfirmationTestQuestionType, number>

  return allocateHamilton(
    CONFIRMATION_TEST_QUESTION_TYPES,
    smoothedWeights,
    CONFIRMATION_TEST_QUESTION_COUNT,
  )
}

type CellAllocation = Record<ConfirmationTestCategory, Record<ConfirmationTestQuestionType, number>>

type FlowEdge = {
  to: number
  reverseIndex: number
  remainingCapacity: number
  initialCapacity: number
  cost: number
}

const addFlowEdge = (
  graph: FlowEdge[][],
  from: number,
  to: number,
  capacity: number,
  cost: number,
): FlowEdge => {
  const forwardEdge: FlowEdge = {
    to,
    reverseIndex: graph[to].length,
    remainingCapacity: capacity,
    initialCapacity: capacity,
    cost,
  }
  const reverseEdge: FlowEdge = {
    to: from,
    reverseIndex: graph[from].length,
    remainingCapacity: 0,
    initialCapacity: 0,
    cost: -cost,
  }
  graph[from].push(forwardEdge)
  graph[to].push(reverseEdge)
  return forwardEdge
}

const sendMinimumCostFlow = (
  graph: FlowEdge[][],
  source: number,
  sink: number,
  requiredFlow: number,
): number => {
  let totalFlow = 0

  while (totalFlow < requiredFlow) {
    const distances = Array<number>(graph.length).fill(Number.POSITIVE_INFINITY)
    const parentNodes = Array<number>(graph.length).fill(-1)
    const parentEdges = Array<number>(graph.length).fill(-1)
    const queue = [source]
    const isQueued = Array<boolean>(graph.length).fill(false)
    distances[source] = 0
    isQueued[source] = true

    for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
      const node = queue[queueIndex]
      isQueued[node] = false

      graph[node].forEach((edge, edgeIndex) => {
        const nextDistance = distances[node] + edge.cost
        if (edge.remainingCapacity <= 0 || nextDistance >= distances[edge.to]) return

        distances[edge.to] = nextDistance
        parentNodes[edge.to] = node
        parentEdges[edge.to] = edgeIndex
        if (!isQueued[edge.to]) {
          queue.push(edge.to)
          isQueued[edge.to] = true
        }
      })
    }

    if (parentNodes[sink] < 0) break

    let increment = requiredFlow - totalFlow
    for (let node = sink; node !== source; node = parentNodes[node]) {
      const edge = graph[parentNodes[node]][parentEdges[node]]
      increment = Math.min(increment, edge.remainingCapacity)
    }
    for (let node = sink; node !== source; node = parentNodes[node]) {
      const edge = graph[parentNodes[node]][parentEdges[node]]
      edge.remainingCapacity -= increment
      graph[node][edge.reverseIndex].remainingCapacity += increment
    }
    totalFlow += increment
  }

  return totalFlow
}

const createCellAllocations = (
  activeCategories: readonly ConfirmationTestCategory[],
  candidates: readonly SamplingCandidate[],
  categoryTargets: Readonly<Record<ConfirmationTestCategory, number>>,
  questionTypeTargets: Readonly<Record<ConfirmationTestQuestionType, number>>,
  previousQuestionIds: ReadonlySet<number>,
): CellAllocation => {
  const source = 0
  const categoryOffset = 1
  const typeOffset = categoryOffset + activeCategories.length
  const sink = typeOffset + CONFIRMATION_TEST_QUESTION_TYPES.length
  const graph = Array.from({ length: sink + 1 }, () => [] as FlowEdge[])
  const cellEdges = Object.fromEntries(
    CONFIRMATION_TEST_CATEGORIES.map((category) => [
      category,
      Object.fromEntries(
        CONFIRMATION_TEST_QUESTION_TYPES.map((questionType) => [questionType, [] as FlowEdge[]]),
      ),
    ]),
  ) as Record<
    ConfirmationTestCategory,
    Record<ConfirmationTestQuestionType, FlowEdge[]>
  >

  activeCategories.forEach((category, categoryIndex) => {
    addFlowEdge(graph, source, categoryOffset + categoryIndex, categoryTargets[category], 0)

    CONFIRMATION_TEST_QUESTION_TYPES.forEach((questionType, typeIndex) => {
      const cellCandidates = candidates.filter(
        (candidate) => candidate.category === category && candidate.questionType === questionType,
      )
      const nonPreviousCount = cellCandidates.filter(
        (candidate) => !previousQuestionIds.has(candidate.questionId),
      ).length
      const previousCount = cellCandidates.length - nonPreviousCount

      if (nonPreviousCount > 0) {
        cellEdges[category][questionType].push(
          addFlowEdge(
            graph,
            categoryOffset + categoryIndex,
            typeOffset + typeIndex,
            nonPreviousCount,
            0,
          ),
        )
      }
      if (previousCount > 0) {
        cellEdges[category][questionType].push(
          addFlowEdge(
            graph,
            categoryOffset + categoryIndex,
            typeOffset + typeIndex,
            previousCount,
            1,
          ),
        )
      }
    })
  })

  // type目標から1問外れるコストを、前週50問をすべて避ける差より大きくする。
  // これによりcategory/type配分を優先し、その制約内で前週再利用を最小化する。
  const typeTargetDeviationCost = CONFIRMATION_TEST_QUESTION_COUNT + 1
  CONFIRMATION_TEST_QUESTION_TYPES.forEach((questionType, typeIndex) => {
    addFlowEdge(graph, typeOffset + typeIndex, sink, questionTypeTargets[questionType], 0)
    addFlowEdge(
      graph,
      typeOffset + typeIndex,
      sink,
      CONFIRMATION_TEST_QUESTION_COUNT,
      typeTargetDeviationCost,
    )
  })

  const totalFlow = sendMinimumCostFlow(
    graph,
    source,
    sink,
    CONFIRMATION_TEST_QUESTION_COUNT,
  )

  const allocations = Object.fromEntries(
    CONFIRMATION_TEST_CATEGORIES.map((category) => [
      category,
      Object.fromEntries(
        CONFIRMATION_TEST_QUESTION_TYPES.map((questionType) => [
          questionType,
          cellEdges[category][questionType].reduce(
            (sum, edge) => sum + edge.initialCapacity - edge.remainingCapacity,
            0,
          ),
        ]),
      ),
    ]),
  ) as CellAllocation

  if (totalFlow < CONFIRMATION_TEST_QUESTION_COUNT) {
    throw new Error('カテゴリ配分を満たす問題が不足しています。')
  }

  return allocations
}

export const sampleConfirmationTestQuestions = <T extends SamplingCandidate>(input: {
  activeCategories: readonly ConfirmationTestCategory[]
  candidates: readonly T[]
  previousQuestionIds?: ReadonlySet<number>
  weekKey: string
}): SamplingResult<T> => {
  if (
    input.activeCategories.length === 0 ||
    new Set(input.activeCategories).size !== input.activeCategories.length ||
    input.activeCategories.some((category) => !isConfirmationTestCategory(category))
  ) {
    throw new Error('確認テストの対象カテゴリが不正です。')
  }

  // 呼び出し元が余分な候補を渡しても、inactiveカテゴリを全配分計算から除外する。
  const activeCategorySet = new Set(input.activeCategories)
  const activeCandidates = input.candidates.filter((candidate) =>
    activeCategorySet.has(candidate.category),
  )

  if (activeCandidates.length < CONFIRMATION_TEST_QUESTION_COUNT) {
    throw new Error('確認テストを作成するには50問以上が必要です。')
  }

  const uniqueQuestionIds = new Set(activeCandidates.map((candidate) => candidate.questionId))
  if (uniqueQuestionIds.size !== activeCandidates.length) {
    throw new Error('抽出候補に同じ問題が重複しています。')
  }

  const categoryTargets = createCategoryTargets(input.activeCategories, activeCandidates)
  const questionTypeTargets = createQuestionTypeTargets(activeCandidates)
  const previousQuestionIds = input.previousQuestionIds ?? new Set<number>()
  const cellAllocations = createCellAllocations(
    input.activeCategories,
    activeCandidates,
    categoryTargets,
    questionTypeTargets,
    previousQuestionIds,
  )
  const selected: T[] = []
  const comparator = compareDeterministically<T>(input.weekKey)

  for (const category of input.activeCategories) {
    for (const questionType of CONFIRMATION_TEST_QUESTION_TYPES) {
      const count = cellAllocations[category][questionType]
      const candidates = activeCandidates
        .filter(
          (candidate) => candidate.category === category && candidate.questionType === questionType,
        )
        .sort((left, right) => {
          const previousDifference =
            Number(previousQuestionIds.has(left.questionId)) -
            Number(previousQuestionIds.has(right.questionId))
          return previousDifference || comparator(left, right)
        })

      selected.push(...candidates.slice(0, count))
    }
  }

  if (
    selected.length !== CONFIRMATION_TEST_QUESTION_COUNT ||
    new Set(selected.map((candidate) => candidate.questionId)).size !== selected.length
  ) {
    throw new Error('50問の一意な確認テスト問題を構成できませんでした。')
  }

  return {
    questions: selected.sort(compareDeterministically<T>(`${input.weekKey}:order`)),
    categoryTargets,
    questionTypeTargets,
    samplingVersion: CONFIRMATION_TEST_SAMPLING_VERSION,
  }
}
