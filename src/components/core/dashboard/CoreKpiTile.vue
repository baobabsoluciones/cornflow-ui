<!--
  CoreKpiTile: a headline figure of a dashboard with what puts it in context: how it moved against
  a comparison, and its trend.
  - `value` and `delta` are given already formatted ("1,240 u", "+4.2%"), so the page decides the
    number format and the unit.
  - `trend`: `up`, `down` or `flat`; by default, read from the sign of `delta`. `good-when` says
    which way is good (`up`, `down`, or `none` when neither is), and colours the delta green or
    red. `delta-label` says against what ("vs published plan").
  - `tone`: colours the value, for a figure that needs attention.
  - `sparkline`: the figure's last values, drawn under it.
  - `caption`: a short line under the value (the scope, the target).
  - `variant`: `card` stands on its own surface; `plain` goes inside a CoreCard.
  - `loading`: placeholders while the figure arrives.
  <CoreKpiTile label="Units short" value="1,240" delta="-12%" good-when="down"
    delta-label="vs published plan" :sparkline="[1800, 1650, 1400, 1240]" />
-->
<template>
  <div
    class="core-kpi-tile"
    :class="[`core-kpi-tile--${variant}`, tone ? `core-tone--${tone} core-kpi-tile--toned` : '']"
    :aria-busy="loading || undefined"
  >
    <dl class="core-kpi-tile__figures">
      <dt class="core-kpi-tile__label">
        <CoreIcon
          v-if="icon"
          :name="icon"
          :size="16"
          class="core-kpi-tile__icon"
        />
        <span>{{ label }}</span>
      </dt>
      <dd class="core-kpi-tile__value">
        <CoreSkeleton
          v-if="loading"
          :width="96"
          :height="28"
        />
        <template v-else>
          {{ value }}
        </template>
      </dd>
      <dd
        v-if="delta && !loading"
        class="core-kpi-tile__delta"
        :class="`core-tone--${deltaTone}`"
      >
        <span class="core-kpi-tile__delta-figure">
          <CoreIcon
            :name="TREND_ICONS[direction]"
            :size="14"
          />
          {{ delta }}
        </span>
        <span
          v-if="deltaLabel"
          class="core-kpi-tile__delta-label"
        >{{ deltaLabel }}</span>
      </dd>
      <dd
        v-if="caption"
        class="core-kpi-tile__caption"
      >
        <CoreSkeleton
          v-if="loading"
          width="60%"
        />
        <template v-else>
          {{ caption }}
        </template>
      </dd>
    </dl>
    <CoreSparkline
      v-if="sparkline?.length && !loading"
      class="core-kpi-tile__sparkline"
      :values="sparkline"
      :tone="sparklineTone"
      area
      :height="36"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreSkeleton from '@cornflow-ui/core/components/core/CoreSkeleton.vue'
import CoreSparkline from '@cornflow-ui/core/components/core/dashboard/CoreSparkline.vue'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreKpiTile' })

export type CoreKpiTrend = 'up' | 'down' | 'flat'

/** A KPI as the components that show several of them take it. */
export interface CoreKpiItem {
  key?: string
  label: string
  value: string
  caption?: string
  icon?: string
  tone?: CoreTone
  delta?: string
  deltaLabel?: string
  trend?: CoreKpiTrend
  goodWhen?: 'up' | 'down' | 'none'
  sparkline?: (number | null)[]
}

const props = withDefaults(
  defineProps<{
    label: string
    value: string
    caption?: string
    icon?: string
    tone?: CoreTone
    delta?: string
    deltaLabel?: string
    trend?: CoreKpiTrend
    goodWhen?: 'up' | 'down' | 'none'
    sparkline?: (number | null)[]
    variant?: 'card' | 'plain'
    loading?: boolean
  }>(),
  {
    caption: '',
    icon: '',
    tone: undefined,
    delta: '',
    deltaLabel: '',
    trend: undefined,
    goodWhen: 'up',
    sparkline: undefined,
    variant: 'card',
    loading: false,
  },
)

const TREND_ICONS: Record<CoreKpiTrend, string> = {
  up: 'mdi-arrow-top-right',
  down: 'mdi-arrow-bottom-right',
  flat: 'mdi-arrow-right',
}

const direction = computed<CoreKpiTrend>(() => {
  if (props.trend) return props.trend
  const sign = props.delta.trim().charAt(0)
  if (sign === '+') return 'up'
  if (sign === '-' || sign === '−') return 'down'
  return 'flat'
})

const deltaTone = computed<CoreTone>(() => {
  if (props.goodWhen === 'none' || direction.value === 'flat') return 'neutral'
  return direction.value === props.goodWhen ? 'success' : 'danger'
})

const sparklineTone = computed<CoreTone>(() => props.tone ?? 'primary')
</script>

<style scoped>
.core-kpi-tile {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
  font-family: var(--font-sans);
  color: var(--color-text);
}

.core-kpi-tile--card {
  padding: calc(var(--spacing) * 4) calc(var(--spacing) * 5);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.core-kpi-tile__figures {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);
  margin: 0;
}

.core-kpi-tile__label {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.core-kpi-tile__label span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.core-kpi-tile__icon {
  color: var(--color-text-subtle);
}

.core-kpi-tile__value {
  display: flex;
  align-items: center;
  min-height: 2rem;
  margin: 0;
  font-size: 1.625rem;
  font-weight: var(--font-weight-medium);
  line-height: var(--leading-tight);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
}

.core-kpi-tile--toned .core-kpi-tile__value,
.core-kpi-tile--toned .core-kpi-tile__icon {
  color: var(--tone-strong);
}

.core-kpi-tile__delta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  margin: 0;
  font-size: var(--text-sm);
}

.core-kpi-tile__delta-figure {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px calc(var(--spacing) * 1.5) 1px calc(var(--spacing) * 1);
  border-radius: var(--radius-full);
  background: var(--tone-soft);
  color: var(--tone-strong);
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
}

.core-kpi-tile__delta-label {
  color: var(--color-text-subtle);
}

.core-kpi-tile__caption {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-subtle);
}

.core-kpi-tile__sparkline {
  margin-top: auto;
}
</style>
