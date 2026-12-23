/**
 * The look of an ApexCharts chart taken from the design tokens: font, text and grid colours,
 * axes, legend and tooltip, so every dashboard's charts read as one family.
 *
 * `baseOptions` is a starting point: a chart spreads it and sets its own type, series colours,
 * axes formatters and annotations on top. `palette` has the token colours, for the series.
 *
 *   const { palette, baseOptions } = useChartTheme(root)
 *   const options = computed(() => ({ ...baseOptions.value, colors: [palette.value.series[0]] }))
 *
 * The tokens are read from `body` when the composable is called, again from `root` when the
 * component mounts, so a screen that overrides them on its own element gets its colours, and again
 * when the app switches between light and dark.
 */
import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import type ApexCharts from 'apexcharts'
import type { ApexOptions } from 'apexcharts'
import { readCssToken } from '@cornflow-ui/core/plugins/vuetify'

export interface ChartPalette {
  /** Light or dark, as the page around the chart is drawn. */
  mode: 'light' | 'dark'
  /** The series colours, `--chart-color-1` onwards. */
  series: string[]
  primary: string
  success: string
  warning: string
  danger: string
  text: string
  textMuted: string
  grid: string
  /** A soft fill for bands and backgrounds. */
  muted: string
  surface: string
  font: string
}

const SERIES_TOKENS = 6

const FALLBACK: ChartPalette = {
  mode: 'light',
  series: ['#326786', '#1e3f4f', '#3ba780', '#4e7f9c', '#7fb3cc', '#2d6a5a'],
  primary: '#1b5e8a',
  success: '#3b7b5e',
  warning: '#dea727',
  danger: '#b43c31',
  text: '#404040',
  textMuted: '#6e6e6e',
  grid: '#ededed',
  muted: '#f5f6f7',
  surface: '#ffffff',
  font: 'Roboto, system-ui, sans-serif',
}

/**
 * `color` mixed with white by `share` (0 to 1), as `tokens.css` lightens the primary for the dark
 * surfaces. A colour it cannot read (a name, a `var()`) is kept as it is.
 */
export function lightenColor(color: string, share: number): string {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color.trim())
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(color.trim())
  let channels: number[]
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((digit) => digit + digit).join('') : hex[1]
    channels = [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16))
  } else if (rgb) {
    channels = rgb.slice(1, 4).map(Number)
  } else {
    return color
  }
  const mixed = channels.map((channel) => Math.round(channel + (255 - channel) * share))
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

/** How much the series colours are lightened on the dark surfaces, as the primary is. */
const DARK_SERIES_LIGHTEN = 0.3

/** The palette as the tokens set it on `element`, with the defaults for what is not set. */
export function readChartPalette(element: Element = document.body): ChartPalette {
  const read = (name: string, fallback: string) => readCssToken(name, element) || fallback
  const themed = element.closest<HTMLElement>('[data-theme]')
  const dark = themed?.dataset.theme === 'dark'
  return {
    mode: dark ? 'dark' : 'light',
    series: FALLBACK.series.map((fallback, index) => {
      const color = index < SERIES_TOKENS ? read(`--chart-color-${index + 1}`, fallback) : fallback
      return dark ? lightenColor(color, DARK_SERIES_LIGHTEN) : color
    }),
    primary: read('--color-primary', FALLBACK.primary),
    success: read('--color-success', FALLBACK.success),
    warning: read('--color-warning', FALLBACK.warning),
    danger: read('--color-danger-strong', FALLBACK.danger),
    text: read('--color-text', FALLBACK.text),
    textMuted: read('--color-text-muted', FALLBACK.textMuted),
    grid: read('--color-divider', FALLBACK.grid),
    muted: read('--color-surface-muted', FALLBACK.muted),
    surface: read('--color-surface', FALLBACK.surface),
    font: getComputedStyle(element).getPropertyValue('--font-sans').trim() || FALLBACK.font,
  }
}

/** Options every chart starts from, in the colours of `palette`. */
export function chartBaseOptions(palette: ChartPalette): ApexOptions {
  const axisLabels = { colors: palette.textMuted, fontSize: '11px', fontFamily: palette.font }
  return {
    chart: {
      fontFamily: palette.font,
      foreColor: palette.textMuted,
      background: 'transparent',
      parentHeightOffset: 0,
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: { enabled: true, speed: 250, animateGradually: { enabled: false } },
    },
    dataLabels: { enabled: false },
    fill: { opacity: 1 },
    grid: {
      borderColor: palette.grid,
      strokeDashArray: 4,
      xaxis: { lines: { show: false } },
      padding: { top: 0, right: 8, bottom: 0, left: 8 },
    },
    xaxis: {
      axisBorder: { show: true, color: palette.grid },
      axisTicks: { show: false },
      crosshairs: { show: false },
      tooltip: { enabled: false },
      labels: { rotate: 0, hideOverlappingLabels: true, trim: false, style: axisLabels },
    },
    yaxis: { labels: { style: axisLabels } },
    legend: {
      position: 'top',
      horizontalAlign: 'left',
      fontSize: '12px',
      fontFamily: palette.font,
      labels: { colors: palette.text },
      markers: { size: 5, strokeWidth: 0, shape: 'circle' },
      itemMargin: { horizontal: 10, vertical: 0 },
    },
    tooltip: { theme: palette.mode, style: { fontSize: '12px', fontFamily: palette.font } },
    states: { active: { filter: { type: 'none' } } },
  }
}

/**
 * ApexCharts draws the x-axis annotations (bands, ranges) over the series. Given as the chart's
 * `mounted` and `updated` events, this puts them behind, so a band shades the plot without
 * covering the bars and lines.
 */
export function annotationsBehindSeries(chart: ApexCharts): void {
  const { el } = chart as unknown as { el: Element }
  const annotations = el.querySelector('.apexcharts-xaxis-annotations')
  annotations?.parentNode?.insertBefore(annotations, annotations.parentNode.firstChild)
}

export function useChartTheme(root?: Ref<HTMLElement | null>) {
  const palette = ref<ChartPalette>(globalThis.document ? readChartPalette() : FALLBACK)

  // The screen's own element may override the tokens of `body`; a new palette redraws the charts.
  const refresh = () => {
    const own = readChartPalette(root?.value ?? document.body)
    if (JSON.stringify(own) !== JSON.stringify(palette.value)) palette.value = own
  }

  // The theme (`plugins/theme`) switches light and dark with `data-theme` on `body`.
  let observer: MutationObserver | undefined

  onMounted(() => {
    if (root?.value) refresh()
    if (typeof MutationObserver === 'undefined') return
    observer = new MutationObserver(refresh)
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] })
  })

  onBeforeUnmount(() => observer?.disconnect())

  const baseOptions = computed(() => chartBaseOptions(palette.value))

  return { palette, baseOptions }
}
