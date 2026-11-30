<script setup lang="ts">
import { computed } from 'vue'
import type { ConfirmationTestRecentResult } from '@/types/confirmationTest'

const props = defineProps<{
  results: readonly ConfirmationTestRecentResult[]
}>()

const CHART_HEIGHT = 240
const MIN_CHART_WIDTH = 320
const POINT_SPACING = 76

const PADDING = {
  top: 28,
  right: 28,
  bottom: 32,
  left: 44,
} as const

const Y_AXIS_TICKS = [0, 25, 50, 75, 100] as const

const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom

// Propsの配列を変更せず、古い週から順番に表示する。
const sortedResults = computed(() =>
  [...props.results].sort((a, b) => a.weekKey.localeCompare(b.weekKey)),
)

const chartWidth = computed(() =>
  Math.max(
    MIN_CHART_WIDTH,
    PADDING.left + PADDING.right + Math.max(sortedResults.value.length - 1, 0) * POINT_SPACING,
  ),
)

const plotWidth = computed(() => chartWidth.value - PADDING.left - PADDING.right)

const getY = (rate: number): number => PADDING.top + ((100 - rate) / 100) * plotHeight

// 正答率と対象週をSVG上の座標へ変換する。
const chartPoints = computed(() => {
  const count = sortedResults.value.length

  return sortedResults.value.map((result, index) => ({
    ...result,
    x:
      count === 1
        ? PADDING.left + plotWidth.value / 2
        : PADDING.left + (index / (count - 1)) * plotWidth.value,
    y: getY(result.correctRate),
    label: result.weekKey.slice(5).replace('-', '/'),
  }))
})

const linePoints = computed(() => chartPoints.value.map(({ x, y }) => `${x},${y}`).join(' '))

const chartDescription = computed(() =>
  sortedResults.value.map((result) => `${result.weekKey}週：${result.correctRate}%`).join('、'),
)
</script>

<template>
  <p v-if="sortedResults.length === 0" class="py-8 text-center app-body-text">
    提出済みの確認テストはまだありません。
  </p>

  <div v-else class="overflow-x-auto">
    <svg
      :viewBox="`0 0 ${chartWidth} ${CHART_HEIGHT}`"
      :style="{ minWidth: `${chartWidth}px` }"
      class="block w-full"
      role="img"
      :aria-label="`確認テスト正答率の推移。${chartDescription}`"
    >
      <!-- 横方向の補助線とY軸の目盛り -->
      <g v-for="rate in Y_AXIS_TICKS" :key="rate">
        <line
          :x1="PADDING.left"
          :x2="chartWidth - PADDING.right"
          :y1="getY(rate)"
          :y2="getY(rate)"
          class="stroke-app-border"
          stroke-dasharray="4 4"
        />

        <text
          :x="PADDING.left - 8"
          :y="getY(rate) + 4"
          text-anchor="end"
          class="fill-app-muted text-xs"
        >
          {{ rate }}%
        </text>
      </g>

      <!-- Y軸 -->
      <line
        :x1="PADDING.left"
        :x2="PADDING.left"
        :y1="getY(100)"
        :y2="getY(0)"
        class="stroke-app-border"
      />

      <!-- X軸 -->
      <line
        :x1="PADDING.left"
        :x2="chartWidth - PADDING.right"
        :y1="getY(0)"
        :y2="getY(0)"
        class="stroke-app-border"
      />

      <!-- 正答率の折れ線 -->
      <polyline
        v-if="chartPoints.length >= 2"
        :points="linePoints"
        class="fill-none stroke-primary"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      <!-- 各週の正答率と対象週 -->
      <g v-for="point in chartPoints" :key="point.attemptId">
        <circle
          :cx="point.x"
          :cy="point.y"
          r="4.5"
          class="fill-primary stroke-white"
          stroke-width="1.5"
        />

        <text
          :x="point.x"
          :y="point.y - 12"
          text-anchor="middle"
          class="fill-primary text-xs font-bold"
        >
          {{ point.correctRate }}%
        </text>

        <text
          :x="point.x"
          :y="CHART_HEIGHT - 8"
          text-anchor="middle"
          class="fill-app-muted text-xs"
        >
          {{ point.label }}
        </text>
      </g>
    </svg>
  </div>
</template>
