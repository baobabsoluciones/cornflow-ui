<!--
  CoreDonut: how a whole splits into a few parts, as a ring with the total in its middle and the
  legend beside it, with each part's value and share.
  - `segments`: `{ key, label, value }` and an optional `color`.
  - `total`: the figure in the middle, already formatted; by default, the sum of the parts.
    `label` goes under it ("Orders").
  - `formatter` writes the values of the legend and the tooltip.
  - A click on an entry of the legend hides its part, and the total follows.
  - `hide-legend` leaves only the ring.
  <CoreDonut label="Hours" :segments="[
    { key: 'regular', label: 'Regular', value: 1240 },
    { key: 'extra', label: 'Overtime', value: 160 },
  ]" />
-->
<template>
  <div
    ref="root"
    class="core-donut"
  >
    <div
      class="core-donut__ring"
      :style="{ width: `${size}px`, height: `${size}px` }"
    >
      <CoreChart
        type="donut"
        :height="size"
        :options="options"
        :series="visible.map((part) => part.value)"
      />
      <div class="core-donut__center">
        <span class="core-donut__total">{{ shownTotal }}</span>
        <span
          v-if="label"
          class="core-donut__label"
        >{{ label }}</span>
      </div>
    </div>
    <CoreChartLegend
      v-if="!hideLegend"
      v-model:hidden="hidden"
      class="core-donut__legend"
      layout="column"
      toggleable
      :items="legendItems"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ApexOptions } from 'apexcharts'
import CoreChart from '@cornflow-ui/core/components/core/dashboard/CoreChart.vue'
import CoreChartLegend, {
  type CoreChartLegendItem,
} from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'
import type { CoreShareSegment } from '@cornflow-ui/core/components/core/dashboard/CoreShareBar.vue'
import {
  formatChartNumber,
  seriesColors,
  type CoreChartFormatter,
} from '@cornflow-ui/core/components/core/dashboard/chartModel'
import { currentLocale } from '@cornflow-ui/core/plugins/i18n'
import { useChartTheme } from '@cornflow-ui/core/composables/useChartTheme'

defineOptions({ name: 'CoreDonut' })

const props = withDefaults(
  defineProps<{
    segments: CoreShareSegment[]
    total?: string
    label?: string
    formatter?: CoreChartFormatter
    size?: number
    hideLegend?: boolean
  }>(),
  { total: '', label: '', formatter: formatChartNumber, size: 180, hideLegend: false },
)

const root = ref<HTMLElement | null>(null)
const { palette, baseOptions } = useChartTheme(root)

const hidden = ref<string[]>([])

const parts = computed(() => {
  const colors = seriesColors(palette.value, props.segments)
  return props.segments.map((segment, index) => ({
    ...segment,
    value: Math.max(0, segment.value),
    color: colors[index],
  }))
})

const visible = computed(() => parts.value.filter((part) => !hidden.value.includes(part.key)))

const visibleTotal = computed(() => visible.value.reduce((sum, part) => sum + part.value, 0))

const shownTotal = computed(() =>
  props.total && hidden.value.length === 0 ? props.total : props.formatter(visibleTotal.value),
)

const share = (value: number) =>
  new Intl.NumberFormat(currentLocale.value, { style: 'percent', maximumFractionDigits: 1 }).format(
    visibleTotal.value ? value / visibleTotal.value : 0,
  )

const legendItems = computed<CoreChartLegendItem[]>(() =>
  parts.value.map((part) => ({
    key: part.key,
    label: part.label,
    color: part.color,
    value: hidden.value.includes(part.key)
      ? props.formatter(part.value)
      : `${props.formatter(part.value)} · ${share(part.value)}`,
  })),
)

const options = computed<ApexOptions>(() => {
  const base = baseOptions.value
  return {
    chart: { ...base.chart, sparkline: { enabled: true } },
    colors: visible.value.map((part) => part.color),
    labels: visible.value.map((part) => part.label),
    legend: { show: false },
    dataLabels: { enabled: false },
    stroke: { width: 2, colors: [palette.value.surface] },
    plotOptions: { pie: { expandOnClick: false, donut: { size: '74%', labels: { show: false } } } },
    states: { hover: { filter: { type: 'darken' } }, active: { filter: { type: 'none' } } },
    tooltip: {
      ...base.tooltip,
      fillSeriesColor: false,
      y: { formatter: (value: number) => `${props.formatter(value)} · ${share(value)}` },
    },
  }
})
</script>

<style scoped>
.core-donut {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 6);
  min-width: 0;
  font-family: var(--font-sans);
}

.core-donut__ring {
  position: relative;
  flex: none;
}

.core-donut__center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  text-align: center;
}

.core-donut__total {
  font-size: var(--text-xl);
  font-weight: var(--font-weight-medium);
  line-height: var(--leading-tight);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.core-donut__label {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.core-donut__legend {
  flex: 1 1 160px;
  min-width: 0;
}
</style>
