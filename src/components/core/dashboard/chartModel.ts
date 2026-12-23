/**
 * The data the core's charts take, in the terms of a dashboard (series, categories, thresholds,
 * bands) rather than ApexCharts options, and the helpers that turn it into those options.
 *
 * A page gives each chart its numbers and a formatter; the colours come from the palette of
 * `useChartTheme`, so every chart follows the app's tokens and the dark mode.
 */
import type { ApexOptions, ApexYAxis, XAxisAnnotations, YAxisAnnotations } from 'apexcharts'
import { computed, ref, watch, type Ref } from 'vue'
import { currentLocale } from '@cornflow-ui/core/plugins/i18n'
import type { ChartPalette } from '@cornflow-ui/core/composables/useChartTheme'
import type { CoreTone } from '@cornflow-ui/core/types/ui'
import type { CoreChartLegendItem } from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'

/** One series of values, one per category. `null` leaves a gap. */
export interface CoreChartSeries {
  key: string
  name: string
  data: (number | null)[]
  /** A CSS colour; without it, the palette's series colour by position. */
  color?: string
}

/** A horizontal line at a value: a target, a capacity, an average. */
export interface CoreChartReferenceLine {
  value: number
  label?: string
  tone?: CoreTone
}

/** A shaded stretch of values, from `from` to `to`: the safe stock between its minimum and maximum. */
export interface CoreChartBand {
  from: number
  to: number
  label?: string
  tone?: CoreTone
}

/**
 * A mark on the categories: a line at `from` ("Today"), or a shaded stretch from `from` to `to`
 * (the frozen horizon, a holiday week). Both are category names.
 */
export interface CoreChartMarker {
  from: string
  to?: string
  label?: string
  tone?: CoreTone
}

/** Writes a value as the page wants it read: unit, decimals, thousands. */
export type CoreChartFormatter = (value: number) => string

/** Where a click on a chart landed. */
export interface CoreChartSelection {
  index: number
  category: string
  series: string
}

/** Numbers in the app's language, with up to two decimals. */
export function formatChartNumber(value: number): string {
  return new Intl.NumberFormat(currentLocale.value, { maximumFractionDigits: 2 }).format(value)
}

/** The palette colour of a tone. */
export function toneColor(palette: ChartPalette, tone: CoreTone = 'neutral'): string {
  switch (tone) {
    case 'primary':
    case 'info':
      return palette.primary
    case 'success':
      return palette.success
    case 'warning':
      return palette.warning
    case 'danger':
      return palette.danger
    default:
      return palette.textMuted
  }
}

/** The colour of each series: its own, or the palette's by position. */
export function seriesColors(palette: ChartPalette, series: { color?: string }[]): string[] {
  return series.map((item, index) => item.color ?? palette.series[index % palette.series.length])
}

/** The label of a line or a band drawn on a chart, in the colour of its tone. */
export const annotationLabel = (text: string | undefined, color: string, palette: ChartPalette) =>
  text
    ? {
        text,
        borderWidth: 0,
        style: {
          color,
          background: 'transparent',
          fontSize: '11px',
          fontFamily: palette.font,
          padding: { left: 0, right: 0, top: 0, bottom: 2 },
        },
      }
    : undefined

/** Reference lines and bands on the value axis. */
export function valueAnnotations(
  palette: ChartPalette,
  referenceLines: CoreChartReferenceLine[],
  bands: CoreChartBand[],
): YAxisAnnotations[] {
  return [
    ...bands.map((band) => {
      const color = toneColor(palette, band.tone ?? 'success')
      return {
        y: band.from,
        y2: band.to,
        fillColor: color,
        opacity: 0.1,
        borderColor: 'transparent',
        label: annotationLabel(band.label, color, palette),
      }
    }),
    ...referenceLines.map((line) => {
      const color = toneColor(palette, line.tone)
      return {
        y: line.value,
        borderColor: color,
        strokeDashArray: 4,
        label: annotationLabel(line.label, color, palette),
      }
    }),
  ]
}

/** Markers on the categories: lines and shaded stretches. */
export function categoryAnnotations(
  palette: ChartPalette,
  markers: CoreChartMarker[],
): XAxisAnnotations[] {
  return markers.map((marker) => {
    const color = toneColor(palette, marker.tone)
    const text = annotationLabel(marker.label, color, palette)
    // Inside the plot, to the right of the line or the start of the stretch.
    const label = text && {
      ...text,
      orientation: 'horizontal',
      position: 'top',
      textAnchor: 'start',
      offsetX: 4,
      offsetY: 14,
    }
    if (marker.to === undefined) {
      return {
        x: marker.from,
        borderColor: color,
        strokeDashArray: 4,
        label,
      }
    }
    return {
      x: marker.from,
      x2: marker.to,
      fillColor: color,
      opacity: 0.08,
      borderColor: 'transparent',
      label: label && { ...label, orientation: 'horizontal', position: 'top' },
    }
  })
}

/** The labels of the value axis, written with the formatter. */
export function valueAxisLabels(base: ApexOptions, formatter: CoreChartFormatter) {
  const labels = (base.yaxis as ApexYAxis | undefined)?.labels ?? {}
  return { ...labels, formatter: (value: number) => (value == null ? '' : formatter(value)) }
}

/**
 * The series of a chart and their comparison, with their colours, their legend and the ones the
 * user hid from it. The comparison (a published plan, a previous run) is drawn dashed, in grey
 * unless it has its own colour.
 */
export function useChartSeries(
  palette: Ref<ChartPalette>,
  series: () => CoreChartSeries[],
  comparison: () => CoreChartSeries[],
) {
  const hidden = ref<string[]>([])

  const entries = computed(() => {
    const own = series()
    const colors = seriesColors(palette.value, own)
    return [
      ...own.map((item, index) => ({ item, color: colors[index], dashed: false })),
      ...comparison().map((item) => ({
        item,
        color: item.color ?? palette.value.textMuted,
        dashed: true,
      })),
    ]
  })

  // A series that leaves the chart takes its hidden mark with it.
  watch(
    () => entries.value.map(({ item }) => item.key),
    (keys) => {
      hidden.value = hidden.value.filter((key) => keys.includes(key))
    },
  )

  const visible = computed(() => entries.value.filter(({ item }) => !hidden.value.includes(item.key)))

  const legendItems = computed<CoreChartLegendItem[]>(() =>
    entries.value.map(({ item, color, dashed }) => ({ key: item.key, label: item.name, color, dashed })),
  )

  return { hidden, visible, legendItems }
}
