<!--
  CoreSparkline: the trend of a figure in a small line, with no axes, to go beside the figure
  (a KPI tile, a table cell). It is drawn in SVG, so a page can hold many.
  - `values`: in order; `null` leaves a gap. The last value is marked with a dot.
  - `tone`: the colour of the line (primary by default).
  - `area`: shades under the line.
  - `label`: what the line shows, for screen readers ("Units short, last 8 weeks").
  It takes the width of its container and the `height` given.
  <CoreSparkline :values="[12, 18, 9, 22, 30]" tone="success" label="Orders, last 5 days" />
-->
<template>
  <div
    class="core-sparkline"
    :class="`core-tone--${tone}`"
    :style="{ height: `${height}px` }"
    role="img"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <svg
      class="core-sparkline__svg"
      :viewBox="`0 0 ${WIDTH} ${height}`"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <template v-if="area">
        <path
          v-for="(segment, index) in segments"
          :key="`area-${index}`"
          class="core-sparkline__area"
          :d="areaPath(segment)"
        />
      </template>
      <path
        v-for="(segment, index) in segments"
        :key="`line-${index}`"
        class="core-sparkline__line"
        :d="linePath(segment)"
      />
    </svg>
    <span
      v-if="last"
      class="core-sparkline__dot"
      :style="{ left: `${(last.x / WIDTH) * 100}%`, top: `${(last.y / height) * 100}%` }"
      aria-hidden="true"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreSparkline' })

const props = withDefaults(
  defineProps<{
    values: (number | null)[]
    tone?: CoreTone
    area?: boolean
    height?: number
    label?: string
  }>(),
  { tone: 'primary', area: false, height: 32, label: '' },
)

interface Point {
  x: number
  y: number
}

const WIDTH = 100
/** Room above and below the line, so its stroke and the dot are not cut. */
const PADDING = 3

const points = computed<(Point | null)[]>(() => {
  const numbers = props.values.filter((value): value is number => value != null)
  if (!numbers.length) return []
  const min = Math.min(...numbers)
  const max = Math.max(...numbers)
  const span = max - min
  const step = props.values.length > 1 ? WIDTH / (props.values.length - 1) : 0
  const usable = props.height - PADDING * 2
  return props.values.map((value, index) => {
    if (value == null) return null
    const share = span === 0 ? 0.5 : (value - min) / span
    return {
      x: props.values.length > 1 ? index * step : WIDTH / 2,
      y: PADDING + (1 - share) * usable,
    }
  })
})

/** The runs of points between gaps. */
const segments = computed<Point[][]>(() => {
  const runs: Point[][] = []
  let run: Point[] = []
  for (const point of points.value) {
    if (point) {
      run.push(point)
    } else if (run.length) {
      runs.push(run)
      run = []
    }
  }
  if (run.length) runs.push(run)
  return runs
})

const last = computed(() => {
  const run = segments.value.at(-1)
  return run?.at(-1) ?? null
})

const linePath = (segment: Point[]) =>
  segment.length === 1
    ? `M${segment[0].x - 0.5},${segment[0].y}h1`
    : segment.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join('')

const areaPath = (segment: Point[]) =>
  `${linePath(segment)}L${segment.at(-1)!.x},${props.height}L${segment[0].x},${props.height}Z`
</script>

<style scoped>
.core-sparkline {
  position: relative;
  width: 100%;
  min-width: 48px;
}

.core-sparkline__svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.core-sparkline__line {
  fill: none;
  stroke: var(--tone);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}

.core-sparkline__area {
  fill: var(--tone);
  opacity: 0.12;
  stroke: none;
}

.core-sparkline__dot {
  position: absolute;
  width: 6px;
  height: 6px;
  border: 1.5px solid var(--color-surface);
  border-radius: var(--radius-full);
  background: var(--tone);
  transform: translate(-50%, -50%);
  box-sizing: content-box;
}
</style>
