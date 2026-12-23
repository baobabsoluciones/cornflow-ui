<!--
  CoreGauge: one figure against its range, on a half circle (capacity used, service level).
  - `value` between `min` (0) and `max` (100); the arc stops at its ends when the value goes past.
  - `display`: the value as it is read ("96%"); by default, the number in the app's language.
  - `label` names the figure, `caption` goes under it ("of 2,200 a week").
  - `tone` colours the arc; or `thresholds`, the tone from each value up
    (`[{ from: 0, tone: 'success' }, { from: 85, tone: 'warning' }, { from: 100, tone: 'danger' }]`).
  - `target`: a mark on the arc at the value to reach.
  <CoreGauge :value="92" display="92%" label="Capacity used" :target="85"
    :thresholds="[{ from: 0, tone: 'success' }, { from: 85, tone: 'warning' }]" />
-->
<template>
  <div
    class="core-gauge"
    :class="`core-tone--${activeTone}`"
    :style="{ width: `${size}px` }"
    role="meter"
    :aria-valuenow="value"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuetext="shown"
    :aria-label="label || undefined"
  >
    <div class="core-gauge__dial">
      <svg
        class="core-gauge__svg"
        viewBox="0 0 100 54"
        aria-hidden="true"
      >
        <path
          class="core-gauge__track"
          :d="ARC"
          pathLength="100"
        />
        <path
          v-if="share > 0"
          class="core-gauge__value"
          :d="ARC"
          pathLength="100"
          :stroke-dasharray="`${share * 100} 100`"
        />
        <line
          v-if="targetMark"
          class="core-gauge__target"
          :x1="targetMark.x1"
          :y1="targetMark.y1"
          :x2="targetMark.x2"
          :y2="targetMark.y2"
        />
      </svg>
      <span class="core-gauge__figure">{{ shown }}</span>
    </div>
    <p
      v-if="label"
      class="core-gauge__label"
    >
      {{ label }}
    </p>
    <p
      v-if="caption"
      class="core-gauge__caption"
    >
      {{ caption }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatChartNumber } from '@cornflow-ui/core/components/core/dashboard/chartModel'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreGauge' })

/** From `from` upwards, the arc takes `tone`. */
export interface CoreGaugeThreshold {
  from: number
  tone: CoreTone
}

const props = withDefaults(
  defineProps<{
    value: number
    min?: number
    max?: number
    display?: string
    label?: string
    caption?: string
    tone?: CoreTone
    thresholds?: CoreGaugeThreshold[]
    target?: number
    size?: number
  }>(),
  {
    min: 0,
    max: 100,
    display: '',
    label: '',
    caption: '',
    tone: 'primary',
    thresholds: () => [],
    target: undefined,
    size: 160,
  },
)

const CENTER = 50
const RADIUS = 42
const ARC = `M${CENTER - RADIUS},${CENTER} A${RADIUS},${RADIUS} 0 0 1 ${CENTER + RADIUS},${CENTER}`

const shareOf = (value: number) => {
  const span = props.max - props.min
  if (span <= 0) return 0
  return Math.min(1, Math.max(0, (value - props.min) / span))
}

const share = computed(() => shareOf(props.value))

const shown = computed(() => props.display || formatChartNumber(props.value))

const activeTone = computed<CoreTone>(() => {
  const reached = [...props.thresholds]
    .sort((a, b) => a.from - b.from)
    .filter((threshold) => props.value >= threshold.from)
  return reached.at(-1)?.tone ?? props.tone
})

const targetMark = computed(() => {
  if (props.target === undefined) return null
  const angle = Math.PI * (1 - shareOf(props.target))
  const point = (radius: number) => ({
    x: CENTER + radius * Math.cos(angle),
    y: CENTER - radius * Math.sin(angle),
  })
  const inner = point(RADIUS - 8)
  const outer = point(RADIUS + 5)
  return { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y }
})
</script>

<style scoped>
.core-gauge {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 100%;
  font-family: var(--font-sans);
  text-align: center;
}

.core-gauge__dial {
  position: relative;
  width: 100%;
}

.core-gauge__svg {
  display: block;
  width: 100%;
  overflow: visible;
}

.core-gauge__track,
.core-gauge__value {
  fill: none;
  stroke-width: 8;
  stroke-linecap: round;
}

.core-gauge__track {
  stroke: var(--color-surface-muted);
}

.core-gauge__value {
  stroke: var(--tone);
  transition: stroke-dasharray var(--duration-base) var(--ease-standard);
}

.core-gauge__target {
  stroke: var(--color-text);
  stroke-width: 1.5;
  stroke-linecap: round;
}

.core-gauge__figure {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--text-2xl);
  font-weight: var(--font-weight-medium);
  line-height: 1;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.core-gauge__label {
  margin: calc(var(--spacing) * 2) 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.core-gauge__caption {
  margin: 2px 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-subtle);
}
</style>
