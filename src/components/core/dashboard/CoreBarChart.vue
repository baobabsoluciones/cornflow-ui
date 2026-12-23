<!--
  CoreBarChart: values by category as columns (or bars, with `horizontal`), side by side or
  `stacked`, in the colours of the app.
  - `series`: `{ key, name, data }`, one value per category; `null` leaves it out.
  - `comparison`: series drawn as a dashed line with points over the columns, to read the plan
    against another one (the published plan, a previous run). Only on vertical columns.
  - `referenceLines`: a target, a capacity or an average, as a dashed line with its label.
  - `formatter`: writes the values of the axis and the tooltip (unit, decimals).
  - `min` / `max`: fix the value axis, so several charts share a scale.
  - The legend shows when there is more than one series; a click on an entry hides its series.
    `hide-legend` leaves it out.
  - `select`: a click on a column gives `{ index, category, series }`.
  <CoreBarChart :categories="['Mon', 'Tue', 'Wed']" stacked
    :series="[{ key: 'a', name: 'Line A', data: [420, 380, 510] }]"
    :reference-lines="[{ value: 450, label: 'Capacity', tone: 'danger' }]"
    :formatter="(value) => `${value} u`" @select="open" />
-->
<template>
  <div
    ref="root"
    class="core-bar-chart"
  >
    <CoreChartLegend
      v-if="showLegend"
      v-model:hidden="hidden"
      class="core-bar-chart__legend"
      :items="legendItems"
      toggleable
    />
    <CoreChart
      :type="withComparison ? 'line' : 'bar'"
      :height="height"
      :options="options"
      :series="apexSeries"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ApexOptions } from 'apexcharts'
import CoreChart from '@cornflow-ui/core/components/core/dashboard/CoreChart.vue'
import CoreChartLegend from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'
import {
  annotationLabel,
  formatChartNumber,
  toneColor,
  useChartSeries,
  valueAnnotations,
  valueAxisLabels,
  type CoreChartFormatter,
  type CoreChartReferenceLine,
  type CoreChartSelection,
  type CoreChartSeries,
} from '@cornflow-ui/core/components/core/dashboard/chartModel'
import { useChartTheme } from '@cornflow-ui/core/composables/useChartTheme'

defineOptions({ name: 'CoreBarChart' })

const props = withDefaults(
  defineProps<{
    categories: string[]
    series: CoreChartSeries[]
    comparison?: CoreChartSeries[]
    stacked?: boolean
    horizontal?: boolean
    referenceLines?: CoreChartReferenceLine[]
    min?: number
    max?: number
    formatter?: CoreChartFormatter
    height?: number
    hideLegend?: boolean
  }>(),
  {
    comparison: () => [],
    stacked: false,
    horizontal: false,
    referenceLines: () => [],
    min: undefined,
    max: undefined,
    formatter: formatChartNumber,
    height: 280,
    hideLegend: false,
  },
)

const emit = defineEmits<{ select: [selection: CoreChartSelection] }>()

const root = ref<HTMLElement | null>(null)
const { palette, baseOptions } = useChartTheme(root)

const { hidden, visible, legendItems } = useChartSeries(
  palette,
  () => props.series,
  () => (props.horizontal ? [] : props.comparison),
)

const withComparison = computed(() => visible.value.some(({ dashed }) => dashed))
const showLegend = computed(() => !props.hideLegend && legendItems.value.length > 1)

const apexSeries = computed(() =>
  visible.value.map(({ item, dashed }) => ({
    name: item.name,
    data: item.data,
    ...(withComparison.value ? { type: dashed ? 'line' : 'column' } : {}),
  })),
)

const options = computed<ApexOptions>(() => {
  const base = baseOptions.value
  const tooltipValue = (value: number | null) => (value == null ? '—' : props.formatter(value))
  const valueAxis = { min: props.min, max: props.max, labels: valueAxisLabels(base, props.formatter) }
  const dashed = visible.value.map((entry) => entry.dashed)

  return {
    ...base,
    chart: {
      ...base.chart,
      stacked: props.stacked,
      stackOnlyBar: true,
      events: {
        dataPointSelection: (_event, _chart, { seriesIndex, dataPointIndex }) => {
          const entry = visible.value[seriesIndex]
          if (!entry || dataPointIndex < 0) return
          emit('select', {
            index: dataPointIndex,
            category: props.categories[dataPointIndex],
            series: entry.item.key,
          })
        },
      },
    },
    colors: visible.value.map((entry) => entry.color),
    legend: { show: false },
    plotOptions: {
      bar: {
        horizontal: props.horizontal,
        columnWidth: '55%',
        barHeight: '60%',
        borderRadius: 3,
        borderRadiusApplication: 'end',
        borderRadiusWhenStacked: 'last',
      },
    },
    stroke: {
      width: dashed.map((isDashed) => (isDashed ? 2 : 0)),
      dashArray: dashed.map((isDashed) => (isDashed ? 5 : 0)),
      curve: 'straight',
    },
    markers: {
      size: dashed.map((isDashed) => (isDashed ? 4 : 0)),
      strokeWidth: 0,
      hover: { sizeOffset: 2 },
    },
    xaxis: {
      ...base.xaxis,
      categories: props.categories,
      ...(props.horizontal ? valueAxis : {}),
    },
    yaxis: props.horizontal ? (base.yaxis as object) : valueAxis,
    annotations: props.horizontal
      ? {
          xaxis: props.referenceLines.map((line) => {
            const color = toneColor(palette.value, line.tone)
            return {
              x: line.value,
              borderColor: color,
              strokeDashArray: 4,
              label: line.label
                ? { ...annotationLabel(line.label, color, palette.value), orientation: 'horizontal' }
                : undefined,
            }
          }),
        }
      : { yaxis: valueAnnotations(palette.value, props.referenceLines, []) },
    tooltip: {
      ...base.tooltip,
      shared: true,
      intersect: false,
      y: { formatter: tooltipValue },
    },
  }
})
</script>

<style scoped>
.core-bar-chart {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  min-width: 0;
}
</style>
