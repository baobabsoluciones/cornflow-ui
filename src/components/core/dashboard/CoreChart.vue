<!--
  CoreChart: an ApexCharts chart that keeps the functions of its options (axis and tooltip
  formatters, events) when the options change.

  vue3-apexcharts passes changed options to the chart through JSON, which drops every function in
  them, so a formatter works on the first draw and is gone after the first filter. CoreChart draws
  the chart again when the content of the options changes (a function counts by its code), and lets
  vue3-apexcharts update the series alone.

  Options with the same content in new objects, as a page that passes an array or a formatter
  inline gives on every render, do not draw the chart again: their functions, which may read newer
  values, go to the chart without an animation.

  Start the options from `useChartTheme`.

  <CoreChart type="bar" :height="300" :options="options" :series="series" />
-->
<template>
  <div class="core-chart" :style="{ minHeight: `${height}px` }">
    <VueApexCharts
      ref="chart"
      :key="revision"
      :type="type"
      :height="height"
      :options="drawnOptions"
      :series="series"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'

defineOptions({ name: 'CoreChart' })

const props = withDefaults(
  defineProps<{
    type: NonNullable<NonNullable<ApexOptions['chart']>['type']>
    options: ApexOptions
    series: ApexOptions['series']
    height?: number
  }>(),
  { height: 300 },
)

/** The content of some options, with each function as its code. */
function contentOf(options: ApexOptions): string {
  return JSON.stringify(options, (_key, value) =>
    typeof value === 'function' ? `ƒ ${String(value)}` : value,
  )
}

const chart = ref<{ chart?: { updateOptions: (...args: unknown[]) => unknown } | null } | null>(null)
const revision = ref(0)
const drawnOptions = shallowRef(props.options)
let drawnContent = contentOf(props.options)

watch(
  () => props.options,
  (options) => {
    const content = contentOf(options)
    if (content !== drawnContent) {
      drawnContent = content
      drawnOptions.value = options
      revision.value += 1
      return
    }
    // The ApexCharts instance takes the options as they are, functions included; no redraw
    // animation, since nothing else changed.
    chart.value?.chart?.updateOptions(options, false, false)
  },
)
</script>

<style scoped>
.core-chart {
  min-width: 0;
}
</style>
