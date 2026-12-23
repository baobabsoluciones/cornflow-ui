import { afterEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import CoreCard from '@cornflow-ui/core/components/core/CoreCard.vue'
import CoreBarChart from '@cornflow-ui/core/components/core/dashboard/CoreBarChart.vue'
import CoreChartLegend from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'
import CoreDonut from '@cornflow-ui/core/components/core/dashboard/CoreDonut.vue'
import CoreGauge from '@cornflow-ui/core/components/core/dashboard/CoreGauge.vue'
import CoreHeatmap from '@cornflow-ui/core/components/core/dashboard/CoreHeatmap.vue'
import CoreKpiRow from '@cornflow-ui/core/components/core/dashboard/CoreKpiRow.vue'
import CoreKpiTile from '@cornflow-ui/core/components/core/dashboard/CoreKpiTile.vue'
import CoreLineChart from '@cornflow-ui/core/components/core/dashboard/CoreLineChart.vue'
import CoreShareBar from '@cornflow-ui/core/components/core/dashboard/CoreShareBar.vue'
import CoreSparkline from '@cornflow-ui/core/components/core/dashboard/CoreSparkline.vue'
import {
  categoryAnnotations,
  formatChartNumber,
  seriesColors,
  toneColor,
  valueAnnotations,
} from '@cornflow-ui/core/components/core/dashboard/chartModel'
import { lightenColor, readChartPalette } from '@cornflow-ui/core/composables/useChartTheme'
import { currentLocale } from '@cornflow-ui/core/plugins/i18n'

vi.mock('vue3-apexcharts', async () => {
  const { defineComponent, h } = await import('vue')
  const { vi } = await import('vitest')
  return {
    default: defineComponent({
      name: 'ApexChartStub',
      props: ['options', 'type', 'height', 'series'],
      // vue3-apexcharts returns the ApexCharts instance from its setup as `chart`.
      setup: () => ({ chart: { updateOptions: vi.fn() } }),
      render: () => h('div', { class: 'chart' }),
    }),
  }
})

afterEach(() => {
  document.body.innerHTML = ''
  delete document.body.dataset.theme
  currentLocale.value = 'en'
})

const apex = (wrapper: ReturnType<typeof mount>) => wrapper.getComponent({ name: 'ApexChartStub' })

const days = ['Mon', 'Tue', 'Wed']
const lines = [
  { key: 'a', name: 'Line A', data: [420, 380, 510] },
  { key: 'b', name: 'Line B', data: [210, null, 190] },
]

describe('chartModel', () => {
  const palette = readChartPalette()

  test('gives each tone its palette colour, and grey without one', () => {
    expect(toneColor(palette, 'danger')).toBe(palette.danger)
    expect(toneColor(palette, 'info')).toBe(palette.primary)
    expect(toneColor(palette)).toBe(palette.textMuted)
  })

  test('colours the series by position unless they bring their own', () => {
    expect(seriesColors(palette, [{}, { color: '#123456' }, {}])).toEqual([
      palette.series[0],
      '#123456',
      palette.series[2],
    ])
  })

  test('draws bands as shaded stretches and reference lines as dashed lines', () => {
    const [band, line] = valueAnnotations(
      palette,
      [{ value: 450, label: 'Capacity', tone: 'danger' }],
      [{ from: 200, to: 600, label: 'Safe stock' }],
    )
    expect(band).toMatchObject({ y: 200, y2: 600, fillColor: palette.success })
    expect(band.label?.text).toBe('Safe stock')
    expect(line).toMatchObject({ y: 450, borderColor: palette.danger, strokeDashArray: 4 })
  })

  test('marks a category with a line, and a stretch of them with a shade', () => {
    const [today, frozen] = categoryAnnotations(palette, [
      { from: 'Wed', label: 'Today' },
      { from: 'Mon', to: 'Tue', label: 'Frozen' },
    ])
    expect(today).toMatchObject({ x: 'Wed', strokeDashArray: 4 })
    expect(today.x2).toBeUndefined()
    expect(frozen).toMatchObject({ x: 'Mon', x2: 'Tue' })
    expect(frozen.label?.text).toBe('Frozen')
  })

  test('writes numbers in the app language', () => {
    expect(formatChartNumber(1234.567)).toBe('1,234.57')
    currentLocale.value = 'es'
    expect(formatChartNumber(12345.5)).toBe('12.345,5')
  })
})

describe('useChartTheme palette', () => {
  test('lightens a colour towards white, and keeps one it cannot read', () => {
    expect(lightenColor('#000000', 0.5)).toBe('#808080')
    expect(lightenColor('#fff', 0.3)).toBe('#ffffff')
    expect(lightenColor('rgb(0, 0, 0)', 1)).toBe('#ffffff')
    expect(lightenColor('var(--x)', 0.3)).toBe('var(--x)')
  })

  test('reads the mode of the page and lightens the series on the dark one', () => {
    const light = readChartPalette()
    document.body.dataset.theme = 'dark'
    const dark = readChartPalette()
    expect(light.mode).toBe('light')
    expect(dark.mode).toBe('dark')
    expect(dark.series[0]).toBe(lightenColor(light.series[0], 0.3))
  })
})

describe('CoreChartLegend', () => {
  const items = [
    { key: 'a', label: 'Line A', color: '#111111' },
    { key: 'b', label: 'Line B', color: '#222222', value: '860', dashed: true },
  ]

  test('lists each colour with its label and value, as text when it is not toggleable', () => {
    const wrapper = mount(CoreChartLegend, { props: { items } })
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.findAll('.core-chart-legend__label').map((label) => label.text())).toEqual([
      'Line A',
      'Line B',
    ])
    expect(wrapper.get('.core-chart-legend__value').text()).toBe('860')
    expect(wrapper.find('.core-chart-legend__swatch--dashed').exists()).toBe(true)
  })

  test('hides and shows a series, but never the last one visible', async () => {
    const wrapper = mount(CoreChartLegend, { props: { items, toggleable: true } })
    await wrapper.findAll('button')[0].trigger('click')
    expect(wrapper.emitted('update:hidden')?.[0]).toEqual([['a']])

    await wrapper.setProps({ hidden: ['a'] })
    const [first, second] = wrapper.findAll('button')
    expect(first.attributes('aria-pressed')).toBe('false')
    expect(second.attributes('disabled')).toBeDefined()

    await first.trigger('click')
    expect(wrapper.emitted('update:hidden')?.[1]).toEqual([[]])
  })
})

describe('CoreBarChart', () => {
  test('draws columns with the series, categories, formatter and reference lines', () => {
    const wrapper = mount(CoreBarChart, {
      props: {
        categories: days,
        series: lines,
        stacked: true,
        max: 900,
        referenceLines: [{ value: 700, label: 'Capacity', tone: 'danger' }],
        formatter: (value: number) => `${value} u`,
      },
    })
    const chart = apex(wrapper)
    expect(chart.props('type')).toBe('bar')
    expect(chart.props('series')).toEqual([
      { name: 'Line A', data: [420, 380, 510] },
      { name: 'Line B', data: [210, null, 190] },
    ])
    const options = chart.props('options')
    expect(options.chart.stacked).toBe(true)
    expect(options.xaxis.categories).toEqual(days)
    expect(options.yaxis.max).toBe(900)
    expect(options.yaxis.labels.formatter(700)).toBe('700 u')
    expect(options.tooltip.y.formatter(null)).toBe('—')
    expect(options.annotations.yaxis[0]).toMatchObject({ y: 700, strokeDashArray: 4 })
    expect(options.legend.show).toBe(false)
    expect(wrapper.findAll('.core-chart-legend__item')).toHaveLength(2)
  })

  test('draws the comparison as a dashed line over the columns', () => {
    const wrapper = mount(CoreBarChart, {
      props: {
        categories: days,
        series: lines.slice(0, 1),
        comparison: [{ key: 'plan', name: 'Published plan', data: [400, 400, 450] }],
      },
    })
    const chart = apex(wrapper)
    expect(chart.props('type')).toBe('line')
    expect(chart.props('series').map((series: { type: string }) => series.type)).toEqual([
      'column',
      'line',
    ])
    expect(chart.props('options').stroke.dashArray).toEqual([0, 5])
  })

  test('puts the values on the horizontal axis when the bars lie, without a comparison', () => {
    const wrapper = mount(CoreBarChart, {
      props: {
        categories: days,
        series: lines.slice(0, 1),
        comparison: [{ key: 'plan', name: 'Published plan', data: [1, 2, 3] }],
        horizontal: true,
        referenceLines: [{ value: 400, label: 'Average' }],
      },
    })
    const options = apex(wrapper).props('options')
    expect(apex(wrapper).props('series')).toHaveLength(1)
    expect(options.plotOptions.bar.horizontal).toBe(true)
    expect(options.annotations.xaxis[0]).toMatchObject({ x: 400 })
    expect(options.annotations.xaxis[0].label.orientation).toBe('horizontal')
  })

  test('leaves out the series hidden from the legend, and has no legend with one series', async () => {
    const wrapper = mount(CoreBarChart, { props: { categories: days, series: lines } })
    await wrapper.findAll('.core-chart-legend button')[0].trigger('click')
    expect(apex(wrapper).props('series').map((series: { name: string }) => series.name)).toEqual([
      'Line B',
    ])

    const single = mount(CoreBarChart, { props: { categories: days, series: lines.slice(0, 1) } })
    expect(single.find('.core-chart-legend').exists()).toBe(false)
  })

  test('says which column was clicked', () => {
    const wrapper = mount(CoreBarChart, { props: { categories: days, series: lines } })
    const { dataPointSelection } = apex(wrapper).props('options').chart.events
    dataPointSelection({}, {}, { seriesIndex: 1, dataPointIndex: 2 })
    expect(wrapper.emitted('select')?.[0]).toEqual([{ index: 2, category: 'Wed', series: 'b' }])
  })

  test('a page that writes its props inline keeps the chart drawn when it renders again', async () => {
    const page = defineComponent({
      setup() {
        const ticks = ref(0)
        return { ticks }
      },
      render() {
        return h('div', [
          h('span', this.ticks),
          h(CoreBarChart, {
            categories: ['Mon', 'Tue', 'Wed'],
            series: [{ key: 'a', name: 'Line A', data: [420, 380, 510] }],
            referenceLines: [{ value: 450, label: 'Capacity' }],
            formatter: (value: number) => `${value} u`,
          }),
        ])
      },
    })
    const wrapper = mount(page)
    const first = apex(wrapper).vm.$.uid

    ;(wrapper.vm as any).ticks += 1
    await nextTick()

    expect(wrapper.find('span').text()).toBe('1')
    expect(apex(wrapper).vm.$.uid).toBe(first)
  })
})

describe('CoreLineChart', () => {
  test('draws lines with their bands, reference lines and markers behind them', () => {
    const wrapper = mount(CoreLineChart, {
      props: {
        categories: days,
        series: lines,
        bands: [{ from: 200, to: 600, label: 'Safe stock' }],
        referenceLines: [{ value: 450, label: 'Target' }],
        markers: [{ from: 'Tue', label: 'Today' }],
        curve: 'stepline',
      },
    })
    const chart = apex(wrapper)
    expect(chart.props('type')).toBe('line')
    const options = chart.props('options')
    expect(options.stroke.curve).toBe('stepline')
    expect(options.annotations.yaxis.map((annotation: { y: number }) => annotation.y)).toEqual([
      200, 450,
    ])
    expect(options.annotations.xaxis[0]).toMatchObject({ x: 'Tue' })
    expect(typeof options.chart.events.mounted).toBe('function')
  })

  test('shades the areas and keeps the comparison as a dashed line', () => {
    const wrapper = mount(CoreLineChart, {
      props: {
        categories: days,
        series: lines.slice(0, 1),
        comparison: [{ key: 'plan', name: 'Published plan', data: [400, 400, 450] }],
        area: true,
      },
    })
    const chart = apex(wrapper)
    expect(chart.props('type')).toBe('area')
    expect(chart.props('series').map((series: { type: string }) => series.type)).toEqual([
      'area',
      'line',
    ])
    expect(chart.props('options').fill.type).toEqual(['gradient', 'solid'])
  })

  test('says which category was clicked', () => {
    const wrapper = mount(CoreLineChart, { props: { categories: days, series: lines } })
    const { click } = apex(wrapper).props('options').chart.events
    click({}, {}, { seriesIndex: -1, dataPointIndex: 1 })
    click({}, {}, { seriesIndex: -1, dataPointIndex: -1 })
    expect(wrapper.emitted('select')).toEqual([[{ index: 1, category: 'Tue', series: 'a' }]])
  })
})

describe('CoreDonut', () => {
  const segments = [
    { key: 'regular', label: 'Regular', value: 300 },
    { key: 'extra', label: 'Overtime', value: 100 },
  ]

  test('shows the total in the middle and each part with its share', () => {
    const wrapper = mount(CoreDonut, { props: { segments, label: 'Hours' } })
    expect(wrapper.get('.core-donut__total').text()).toBe('400')
    expect(wrapper.get('.core-donut__label').text()).toBe('Hours')
    expect(apex(wrapper).props('series')).toEqual([300, 100])
    expect(wrapper.findAll('.core-chart-legend__value').map((value) => value.text())).toEqual([
      '300 · 75%',
      '100 · 25%',
    ])
  })

  test('takes the part hidden from the legend out of the ring and the total', async () => {
    const wrapper = mount(CoreDonut, { props: { segments, total: '400 h' } })
    expect(wrapper.get('.core-donut__total').text()).toBe('400 h')
    await wrapper.findAll('.core-chart-legend button')[1].trigger('click')
    expect(apex(wrapper).props('series')).toEqual([300])
    expect(wrapper.get('.core-donut__total').text()).toBe('300')
  })
})

describe('CoreShareBar', () => {
  test('splits the bar by share and leaves out the parts with no value', () => {
    const wrapper = mount(CoreShareBar, {
      props: {
        segments: [
          { key: 'store', label: 'Store', value: 600 },
          { key: 'online', label: 'Online', value: 400 },
          { key: 'phone', label: 'Phone', value: 0 },
        ],
      },
    })
    const parts = wrapper.findAll('.core-share-bar__part')
    expect(parts).toHaveLength(2)
    expect(parts[0].attributes('style')).toContain('flex-grow: 600')
    expect(parts[0].attributes('title')).toBe('Store · 60%')
    expect(wrapper.get('[role="img"]').attributes('aria-label')).toBe('Store 60%, Online 40%')
    expect(wrapper.findAll('.core-chart-legend__value').map((value) => value.text())).toEqual([
      '600 · 60%',
      '400 · 40%',
    ])
  })
})

describe('CoreGauge', () => {
  const thresholds = [
    { from: 85, tone: 'warning' as const },
    { from: 0, tone: 'success' as const },
    { from: 100, tone: 'danger' as const },
  ]

  test('is a meter with its value, label and caption', () => {
    const wrapper = mount(CoreGauge, {
      props: { value: 72, display: '72%', label: 'Capacity used', caption: 'of 2,200' },
    })
    const meter = wrapper.get('[role="meter"]')
    expect(meter.attributes('aria-valuenow')).toBe('72')
    expect(meter.attributes('aria-valuetext')).toBe('72%')
    expect(wrapper.get('.core-gauge__figure').text()).toBe('72%')
    expect(wrapper.get('.core-gauge__value').attributes('stroke-dasharray')).toBe('72 100')
    expect(wrapper.get('.core-gauge__caption').text()).toBe('of 2,200')
  })

  test('takes the tone of the highest threshold reached and stops the arc at its end', () => {
    const wrapper = mount(CoreGauge, { props: { value: 108, thresholds } })
    expect(wrapper.classes()).toContain('core-tone--danger')
    expect(wrapper.get('.core-gauge__value').attributes('stroke-dasharray')).toBe('100 100')

    const middle = mount(CoreGauge, { props: { value: 90, thresholds } })
    expect(middle.classes()).toContain('core-tone--warning')
  })

  test('marks the target on the arc', () => {
    const wrapper = mount(CoreGauge, { props: { value: 40, target: 50 } })
    const mark = wrapper.get('.core-gauge__target')
    expect(Number(mark.attributes('x1'))).toBeCloseTo(50)
    expect(Number(mark.attributes('y1'))).toBeLessThan(50)
  })
})

describe('CoreSparkline', () => {
  test('draws one line for each run of values, and marks the last one', () => {
    const wrapper = mount(CoreSparkline, {
      props: { values: [10, 20, null, 15, 30], label: 'Orders', area: true },
    })
    expect(wrapper.findAll('.core-sparkline__line')).toHaveLength(2)
    expect(wrapper.findAll('.core-sparkline__area')).toHaveLength(2)
    expect(wrapper.get('[role="img"]').attributes('aria-label')).toBe('Orders')
    expect(wrapper.get('.core-sparkline__dot').attributes('style')).toContain('left: 100%')
  })

  test('draws flat values in the middle, and nothing without values', () => {
    const flat = mount(CoreSparkline, { props: { values: [5, 5, 5], height: 30 } })
    expect(flat.get('.core-sparkline__line').attributes('d')).toBe('M0,15L50,15L100,15')

    const empty = mount(CoreSparkline, { props: { values: [null, null] } })
    expect(empty.find('.core-sparkline__line').exists()).toBe(false)
    expect(empty.find('.core-sparkline__dot').exists()).toBe(false)
  })
})

describe('CoreHeatmap', () => {
  const columns = [
    { key: 'h1', label: '06:00' },
    { key: 'h2', label: '07:00' },
    { key: 'h3', label: '08:00' },
  ]
  const rows = [
    { key: 'a', label: 'Line A', caption: '120 u/h', cells: { h1: 50, h2: 100, h3: 150 } },
    { key: 'b', label: 'Line B', cells: { h1: 0, h2: null } },
  ]
  const swatches = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('.core-heatmap__swatch')

  test('shades each value from the smallest to the largest', () => {
    const wrapper = mount(CoreHeatmap, { props: { columns, rows, showValues: true } })
    const [low, mid, high, zero, missing] = swatches(wrapper)
    expect(low.attributes('style')).toContain('--heat: 35%')
    expect(mid.attributes('style')).toContain('--heat: 63%')
    expect(high.attributes('style')).toContain('--heat: 90%')
    expect(high.classes()).toContain('is-strong')
    expect(zero.attributes('style')).toContain('--heat: 8%')
    expect(missing.classes()).toContain('is-empty')
    expect(high.text()).toBe('150')
    expect(wrapper.get('.core-heatmap__row-caption').text()).toBe('120 u/h')
    expect(wrapper.findAll('.core-heatmap__scale span').map((span) => span.text())).toEqual([
      '0',
      '',
      '150',
    ])
  })

  test('shades above the midpoint in danger on a diverging scale', () => {
    const wrapper = mount(CoreHeatmap, {
      props: { columns, rows, scale: 'diverging', midpoint: 100 },
    })
    const [below, at, above] = swatches(wrapper)
    expect(below.classes()).toContain('core-tone--primary')
    expect(at.attributes('style')).toContain('--heat: 8%')
    expect(above.classes()).toContain('core-tone--danger')
    expect(above.attributes('style')).toContain('--heat: 90%')
  })

  test('picks a cell with a value, and lets go of it on a second click', async () => {
    const wrapper = mount(CoreHeatmap, { props: { columns, rows, selectable: true } })
    expect(swatches(wrapper)[4].element.tagName).toBe('SPAN')
    await swatches(wrapper)[1].trigger('click')
    expect(wrapper.emitted('update:selected')?.[0]).toEqual([{ row: 'a', column: 'h2' }])

    await wrapper.setProps({ selected: { row: 'a', column: 'h2' } })
    expect(swatches(wrapper)[1].attributes('aria-pressed')).toBe('true')
    await swatches(wrapper)[1].trigger('click')
    expect(wrapper.emitted('update:selected')?.[1]).toEqual([null])
  })
})

describe('CoreKpiTile', () => {
  test('shows the figure, its delta against the comparison and its trend', () => {
    const wrapper = mount(CoreKpiTile, {
      props: {
        label: 'Units planned',
        value: '18,420',
        delta: '+4.2%',
        deltaLabel: 'vs published plan',
        sparkline: [1, 2, 3],
      },
    })
    expect(wrapper.get('dt').text()).toBe('Units planned')
    expect(wrapper.get('.core-kpi-tile__value').text()).toBe('18,420')
    const delta = wrapper.get('.core-kpi-tile__delta')
    expect(delta.classes()).toContain('core-tone--success')
    expect(delta.find('.mdi-arrow-top-right').exists()).toBe(true)
    expect(delta.text()).toContain('vs published plan')
    expect(wrapper.find('.core-sparkline').exists()).toBe(true)
  })

  test('colours the delta by which way is good', () => {
    const down = (props: Record<string, unknown>) =>
      mount(CoreKpiTile, { props: { label: 'Units short', value: '1,240', ...props } }).get(
        '.core-kpi-tile__delta',
      )
    expect(down({ delta: '-12%', goodWhen: 'down' }).classes()).toContain('core-tone--success')
    expect(down({ delta: '−3', goodWhen: 'up' }).classes()).toContain('core-tone--danger')
    expect(down({ delta: '+1 pt', goodWhen: 'none' }).classes()).toContain('core-tone--neutral')
    expect(down({ delta: '0%' }).find('.mdi-arrow-right').exists()).toBe(true)
    expect(down({ delta: '12', trend: 'down' }).classes()).toContain('core-tone--danger')
  })

  test('shows placeholders while it loads', () => {
    const wrapper = mount(CoreKpiTile, {
      props: { label: 'Cost', value: '€ 412k', delta: '+1%', sparkline: [1, 2], loading: true },
    })
    expect(wrapper.attributes('aria-busy')).toBe('true')
    expect(wrapper.find('.core-skeleton').exists()).toBe(true)
    expect(wrapper.find('.core-kpi-tile__delta').exists()).toBe(false)
    expect(wrapper.find('.core-sparkline').exists()).toBe(false)
  })
})

describe('CoreKpiRow', () => {
  test('lays out a tile for each KPI, in the variant and state of the row', () => {
    const wrapper = mount(CoreKpiRow, {
      props: {
        items: [
          { label: 'Units short', value: '1,240' },
          { label: 'Capacity used', value: '96%' },
        ],
        variant: 'plain',
        minWidth: 160,
      },
    })
    const tiles = wrapper.findAllComponents(CoreKpiTile)
    expect(tiles).toHaveLength(2)
    expect(tiles[0].classes()).toContain('core-kpi-tile--plain')
    expect(wrapper.attributes('style')).toContain('minmax(160px, 1fr)')
  })
})

describe('CoreCard states', () => {
  test('shows a placeholder while it loads', () => {
    const wrapper = mount(CoreCard, {
      props: { title: 'Units', loading: true, bodyHeight: 180 },
      slots: { default: 'chart' },
    })
    expect(wrapper.get('.core-card__body').attributes('aria-busy')).toBe('true')
    expect(wrapper.find('.core-skeleton').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('chart')
  })

  test('shows the error, with "Try again" only when the page listens to retry', async () => {
    const onRetry = vi.fn()
    const wrapper = mount(CoreCard, {
      props: { error: 'No table production', onRetry },
      slots: { default: 'chart' },
    })
    expect(wrapper.get('.core-alert').text()).toContain('No table production')
    await wrapper.get('.core-alert button').trigger('click')
    expect(onRetry).toHaveBeenCalledOnce()

    const silent = mount(CoreCard, { props: { error: 'No table production' } })
    expect(silent.find('.core-alert button').exists()).toBe(false)
  })

  test('says there is nothing to show, with its own text or the empty slot', async () => {
    const wrapper = mount(CoreCard, { props: { empty: true }, slots: { default: 'chart' } })
    expect(wrapper.get('.core-empty-state').text()).toBe('No data to show')

    await wrapper.setProps({ empty: 'No production in these dates' })
    expect(wrapper.get('.core-empty-state').text()).toBe('No production in these dates')

    const custom = mount(CoreCard, { props: { empty: true }, slots: { empty: 'Pick a line' } })
    expect(custom.get('.core-card__body').text()).toBe('Pick a line')
  })

  test('shows its body when it has something to show', async () => {
    const wrapper = mount(CoreCard, { props: { empty: false }, slots: { default: 'chart' } })
    await nextTick()
    expect(wrapper.get('.core-card__body').text()).toBe('chart')
  })
})
