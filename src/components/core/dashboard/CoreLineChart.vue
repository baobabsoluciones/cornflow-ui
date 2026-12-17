<!--
  CoreLineChart: how values move along the categories (days, weeks), as lines or shaded `area`s.
  - `series`: `{ key, name, data }`, one value per category; `null` leaves a gap.
  - `comparison`: series drawn dashed, to read the plan against another one (the published plan,
    a previous run).
  - `bands`: shaded stretches of values with their label, as the safe stock between its minimum
    and its maximum.
  - `referenceLines`: a target, a capacity or an average, as a dashed line with its label.
  - `markers`: marks on the categories, a line at one (`{ from: 'Wed 5', label: 'Today' }`) or a
    shaded stretch between two (`{ from, to, label }`, the frozen horizon).
  - `curve`: `straight`, `smooth`, or `stepline` for values that hold until they change.
  - `formatter`, `min`, `max`, `hide-legend` and `select` as in CoreBarChart.
  <CoreLineChart :categories="days" :series="stock"
    :bands="[{ from: 200, to: 600, label: 'Safe stock' }]"
    :markers="[{ from: 'Wed 5', label: 'Today' }]" />
-->
<template>
  <div
    ref="root"
    class="core-line-chart"
  >
    <CoreChartLegend
      v-if="showLegend"
      v-model:hidden="hidden"
      class="core-line-chart__legend"
      :items="legendItems"
      toggleable
    />
    <CoreChart
      :type="area ? 'area' : 'line'"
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
  categoryAnnotations,
  formatChartNumber,
  useChartSeries,
  valueAnnotations,
  valueAxisLabels,
  type CoreChartBand,
  type CoreChartFormatter,
  type CoreChartMarker,
  type CoreChartReferenceLine,
  type CoreChartSelection,
  type CoreChartSeries,
} from '@cornflow-ui/core/components/core/dashboard/chartModel'
import { annotationsBehindSeries, useChartTheme } from '@cornflow-ui/core/composables/useChartTheme'

defineOptions({ name: 'CoreLineChart' })

const props = withDefaults(
  defineProps<{
    categories: string[]
    series: CoreChartSeries[]
    comparison?: CoreChartSeries[]
    area?: boolean
    curve?: 'straight' | 'smooth' | 'stepline'
    bands?: CoreChartBand[]
    referenceLines?: CoreChartReferenceLine[]
    markers?: CoreChartMarker[]
    min?: number
    max?: number
    formatter?: CoreChartFormatter
    height?: number
    hideLegend?: boolean
  }>(),
  {
    comparison: () => [],
    area: false,
    curve: 'straight',
    bands: () => [],
    referenceLines: () => [],
    markers: () => [],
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
  () => props.comparison,
)

const showLegend = computed(() => !props.hideLegend && legendItems.value.length > 1)

const apexSeries = computed(() =>
  visible.value.map(({ item, dashed }) => ({
    name: item.name,
    data: item.data,
    ...(props.area ? { type: dashed ? 'line' : 'area' } : {}),
  })),
)

const options = computed<ApexOptions>(() => {
  const base = baseOptions.value
  const dashed = visible.value.map((entry) => entry.dashed)
  const many = props.categories.length > 40

  return {
    ...base,
    chart: {
      ...base.chart,
      events: {
        mounted: annotationsBehindSeries,
        updated: annotationsBehindSeries,
        click: (_event, _chart, { seriesIndex, dataPointIndex }) => {
          if (dataPointIndex == null || dataPointIndex < 0) return
          const entry = visible.value[seriesIndex] ?? visible.value[0]
          if (!entry) return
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
    stroke: {
      width: 2,
      curve: props.curve,
      dashArray: dashed.map((isDashed) => (isDashed ? 5 : 0)),
    },
    fill: props.area
      ? {
          type: dashed.map((isDashed) => (isDashed ? 'solid' : 'gradient')),
          opacity: dashed.map((isDashed) => (isDashed ? 1 : 0.25)),
          gradient: { shadeIntensity: 0, opacityFrom: 0.3, opacityTo: 0.02, stops: [0, 100] },
        }
      : { opacity: 1 },
    markers: { size: 0, strokeWidth: 0, hover: { size: 4 } },
    xaxis: {
      ...base.xaxis,
      categories: props.categories,
      tickAmount: many ? 12 : undefined,
    },
    yaxis: { min: props.min, max: props.max, labels: valueAxisLabels(base, props.formatter) },
    annotations: {
      yaxis: valueAnnotations(palette.value, props.referenceLines, props.bands),
      xaxis: categoryAnnotations(palette.value, props.markers),
    },
    tooltip: {
      ...base.tooltip,
      shared: true,
      intersect: false,
      y: { formatter: (value: number | null) => (value == null ? '—' : props.formatter(value)) },
    },
  }
})
</script>

<style scoped>
.core-line-chart {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  min-width: 0;
}
</style>
