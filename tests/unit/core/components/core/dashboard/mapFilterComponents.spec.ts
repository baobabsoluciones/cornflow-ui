import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import CoreFilterBar from '@cornflow-ui/core/components/core/dashboard/CoreFilterBar.vue'
import CoreMap from '@cornflow-ui/core/components/core/dashboard/CoreMap.vue'
import {
  decodeFilters,
  encodeFilters,
  initialFilters,
  matchesFilters,
  sameFilter,
  type CoreFilterField,
} from '@cornflow-ui/core/components/core/dashboard/filterModel'
import { readChartPalette } from '@cornflow-ui/core/composables/useChartTheme'
import { useDashboardFilters } from '@cornflow-ui/core/composables/useDashboardFilters'
import { createEnI18n } from '../data-table/i18nEn'

/** A stand-in for Leaflet that keeps what the map was asked to draw. */
const leaflet = vi.hoisted(() => {
  const state = { maps: [] as any[], size: { x: 400, y: 300 } }
  const layer = (kind: string, at: unknown, style: Record<string, unknown>) => {
    const handlers: Record<string, () => void> = {}
    const item: any = {
      kind,
      at,
      style,
      tooltip: null as HTMLElement | null,
      handlers,
      setStyle: (next: Record<string, unknown>) => {
        item.style = next
      },
      bindTooltip: (element: HTMLElement) => {
        item.tooltip = element
        return item
      },
      on: (event: string, handler: () => void) => {
        handlers[event] = handler
        return item
      },
      addTo: (group: any) => {
        group.layers.push(item)
        return item
      },
      bringToFront: vi.fn(),
    }
    return item
  }
  const L = {
    map: (element: HTMLElement, options: unknown) => {
      const map = {
        element,
        options,
        getSize: () => state.size,
        getZoom: () => 5,
        setView: vi.fn(),
        fitBounds: vi.fn(),
        invalidateSize: vi.fn(),
        remove: vi.fn(),
      }
      state.maps.push(map)
      return map
    },
    tileLayer: (url: string, options: unknown) => ({ url, options, addTo: () => undefined }),
    layerGroup: () => {
      const group: any = {
        layers: [] as any[],
        addTo: () => group,
        clearLayers: () => {
          group.layers = []
        },
      }
      return group
    },
    circleMarker: (at: unknown, style: Record<string, unknown>) => layer('point', at, style),
    polyline: (at: unknown, style: Record<string, unknown>) => layer('route', at, style),
    latLngBounds: (places: unknown) => ({ places }),
  }
  return { state, L }
})

vi.mock('leaflet', () => ({ default: leaflet.L }))

vi.mock('vue3-apexcharts', () => ({ default: { name: 'ApexChartStub', render: () => null } }))

// The components are unmounted after each test by the setup file; the page is left to them.
afterEach(() => {
  leaflet.state.maps = []
  leaflet.state.size = { x: 400, y: 300 }
})

const palette = readChartPalette()

describe('filterModel', () => {
  const fields: CoreFilterField[] = [
    { key: 'line', label: 'Line', type: 'select', options: [{ value: 1, title: 'A' }, { value: 2, title: 'B' }] },
    { key: 'products', label: 'Products', type: 'multi', options: [{ value: 'x', title: 'X' }, { value: 'y', title: 'Y' }] },
    { key: 'day', label: 'Day', type: 'dateRange' },
    {
      key: 'stock',
      label: 'Stock',
      type: 'segmented',
      options: [{ value: 'all', label: 'All' }, { value: 'low', label: 'Low' }],
      allValue: 'all',
      accessor: (row: { stock: number }) => (row.stock < 10 ? 'low' : 'high'),
    },
    { key: 'unit', label: 'Show', type: 'segmented', options: [{ value: 'u', label: 'Units' }, { value: 'h', label: 'Hours' }] },
    { key: 'q', label: 'Search', type: 'search' },
  ]
  const row = { line: 1, products: ['x'], day: '2026-03-05T10:00:00', stock: 4, name: 'North depot' }

  test('starts every filter empty, then at its default', () => {
    expect(initialFilters(fields, { line: 2 })).toEqual({
      line: 2,
      products: [],
      day: { from: null, to: null },
      stock: 'all',
      unit: 'u',
      q: '',
    })
  })

  test('compares values as the filter reads them', () => {
    expect(sameFilter(fields[0], 1, '1')).toBe(true)
    expect(sameFilter(fields[1], ['y', 'x'], ['x', 'y'])).toBe(true)
    expect(sameFilter(fields[2], { from: '2026-01-01', to: null }, { from: '2026-01-01' })).toBe(true)
    expect(sameFilter(fields[5], ' north ', 'north')).toBe(true)
  })

  test('lets a row through only when it passes every filter', () => {
    const empty = initialFilters(fields)
    expect(matchesFilters(row, empty, fields)).toBe(true)
    expect(matchesFilters(row, { ...empty, line: '1' }, fields)).toBe(true)
    expect(matchesFilters(row, { ...empty, line: 2 }, fields)).toBe(false)
    expect(matchesFilters(row, { ...empty, products: ['y', 'x'] }, fields)).toBe(true)
    expect(matchesFilters(row, { ...empty, products: ['y'] }, fields)).toBe(false)
    expect(matchesFilters(row, { ...empty, day: { from: '2026-03-05', to: null } }, fields)).toBe(true)
    expect(matchesFilters(row, { ...empty, day: { from: null, to: '2026-03-04' } }, fields)).toBe(false)
    expect(matchesFilters(row, { ...empty, stock: 'low' }, fields)).toBe(true)
    expect(matchesFilters({ ...row, stock: 40 }, { ...empty, stock: 'low' }, fields)).toBe(false)
    expect(matchesFilters(row, { ...empty, unit: 'h' }, fields)).toBe(true)
    expect(matchesFilters(row, { ...empty, q: 'NORTH' }, fields)).toBe(true)
    expect(matchesFilters(row, { ...empty, q: 'south' }, fields)).toBe(false)
  })

  test('writes in the URL only what differs from the base, and reads it back as it was', () => {
    const base = initialFilters(fields)
    const values = {
      ...base,
      line: 2,
      products: ['x', 'y'],
      day: { from: '2026-01-05', to: null },
      unit: 'h',
      q: 'north',
    }
    const query = encodeFilters(fields, values, base)
    expect(query).toEqual({ line: '2', products: 'x,y', day: '2026-01-05..', unit: 'h', q: 'north' })
    expect(decodeFilters(fields, query, base)).toEqual(values)
  })

  test('leaves a filter at its base when the URL has a value it does not know', () => {
    const base = initialFilters(fields)
    expect(decodeFilters(fields, { line: '9', day: 'yesterday', unit: 'km' }, base)).toEqual(base)
  })
})

describe('useDashboardFilters', () => {
  const fields: CoreFilterField[] = [
    { key: 'line', label: 'Line', type: 'select', options: [{ value: 'a', title: 'A' }, { value: 'b', title: 'B' }] },
    { key: 'q', label: 'Search', type: 'search' },
  ]

  async function mountWith(
    options: Parameters<typeof useDashboardFilters>[1],
    path = '/dash',
    withFields: Parameters<typeof useDashboardFilters>[0] = fields,
  ) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/dash', component: { render: () => null } }],
    })
    await router.push(path)
    let api!: ReturnType<typeof useDashboardFilters>
    const Host = defineComponent({
      setup() {
        api = useDashboardFilters(withFields, options)
        return () => h('div')
      },
    })
    mount(Host, { global: { plugins: [router] } })
    return { api, router }
  }

  test('starts at the defaults, counts the filters set, resets and filters rows', async () => {
    const { api } = await mountWith({ defaults: { line: 'a' } })
    expect(api.filters.value).toEqual({ line: 'a', q: '' })
    expect(api.activeCount.value).toBe(0)

    api.filters.value = { line: 'b', q: 'x' }
    expect(api.activeKeys.value).toEqual(['line', 'q'])
    expect(api.isActive('line')).toBe(true)
    expect(api.filterRows([{ line: 'a' }, { line: 'b', name: 'x1' }, { line: 'b', name: 'y' }])).toEqual([
      { line: 'b', name: 'x1' },
    ])

    api.reset()
    expect(api.filters.value).toEqual({ line: 'a', q: '' })
  })

  test('keeps the filters in the URL, under a prefix, with the page parameters', async () => {
    const { api, router } = await mountWith({ syncWithUrl: 'f_' }, '/dash?tab=2&f_line=b')
    expect(api.filters.value.line).toBe('b')

    api.filters.value = { ...api.filters.value, q: 'north' }
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ tab: '2', f_line: 'b', f_q: 'north' })

    api.reset()
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ tab: '2' })
  })

  test('takes the values in the URL once the options come, and leaves the URL as it was until then', async () => {
    const lazyFields = ref<CoreFilterField[]>([
      { key: 'line', label: 'Line', type: 'select', options: [] },
      { key: 'products', label: 'Products', type: 'multi', options: [] },
      { key: 'q', label: 'Search', type: 'search' },
    ])
    const { api, router } = await mountWith({ syncWithUrl: true }, '/dash?line=2&products=a,b', lazyFields)
    expect(api.filters.value).toMatchObject({ line: null, products: [] })

    // The options arrive from the API after the page opened.
    lazyFields.value = [
      { key: 'line', label: 'Line', type: 'select', options: [{ value: 1, title: 'L1' }, { value: 2, title: 'L2' }] },
      {
        key: 'products',
        label: 'Products',
        type: 'multi',
        options: [{ value: 'a', title: 'A' }, { value: 'b', title: 'B' }, { value: 'c', title: 'C' }],
      },
      { key: 'q', label: 'Search', type: 'search' },
    ]
    await flushPromises()
    expect(api.filters.value).toMatchObject({ line: 2, products: ['a', 'b'] })
    expect(router.currentRoute.value.query).toEqual({ line: '2', products: 'a,b' })

    // Another filter the user changes keeps them in the URL.
    api.filters.value = { ...api.filters.value, q: 'north' }
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ line: '2', products: 'a,b', q: 'north' })
  })

  test('follows defaults that change until the user changes a filter', async () => {
    const defaults = ref<Record<string, unknown>>({ line: 'a' })
    const { api } = await mountWith({ defaults })
    expect(api.filters.value.line).toBe('a')

    defaults.value = { line: 'b' }
    await flushPromises()
    expect(api.filters.value.line).toBe('b')

    api.filters.value = { ...api.filters.value, q: 'north' }
    await flushPromises()
    defaults.value = { line: 'a' }
    await flushPromises()
    expect(api.filters.value).toEqual({ line: 'b', q: 'north' })

    api.reset()
    expect(api.filters.value).toEqual({ line: 'a', q: '' })
  })
})

describe('CoreFilterBar', () => {
  const fields: CoreFilterField[] = [
    { key: 'line', label: 'Line', type: 'select', options: [{ value: 'a', title: 'Line A' }, { value: 'b', title: 'Line B' }] },
    {
      key: 'products',
      label: 'Products',
      type: 'multi',
      options: [
        { value: 'x', title: 'Bolts' },
        { value: 'y', title: 'Nuts' },
        { value: 'z', title: 'Pipes' },
      ],
    },
    {
      key: 'horizon',
      label: 'Horizon',
      type: 'dateRange',
      presets: [{ key: 'q1', label: 'First quarter', from: '2026-01-01', to: '2026-03-31' }],
    },
    { key: 'unit', label: 'Show', type: 'segmented', options: [{ value: 'u', label: 'Units' }, { value: 'h', label: 'Hours' }] },
    { key: 'q', label: 'Search', type: 'search' },
  ]
  const empty = initialFilters(fields)

  async function mountBar(modelValue = empty, extra: Record<string, unknown> = {}) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const wrapper = mount(CoreFilterBar, {
      props: { fields, modelValue, ...extra },
      global: { plugins: [createEnI18n()] },
      attachTo: host,
    })
    await flushPromises()
    return wrapper
  }

  const lastValue = (wrapper: Awaited<ReturnType<typeof mountBar>>) =>
    wrapper.emitted('update:modelValue')?.at(-1)?.[0] as Record<string, unknown>

  async function openChip(wrapper: Awaited<ReturnType<typeof mountBar>>, key: string) {
    await wrapper.get(`[data-testid="filter-${key}"] .filter-chip__main`).trigger('click')
    await flushPromises()
  }

  test('draws each filter and its value, and no reset while nothing is set', async () => {
    const wrapper = await mountBar({ ...empty, line: 'b', products: ['x', 'z'] })
    expect(wrapper.get('[data-testid="filter-line"]').text()).toContain('Line B')
    expect(wrapper.get('[data-testid="filter-products"]').text()).toContain('Bolts +1')
    expect(wrapper.get('[data-testid="filter-horizon"]').text()).toContain('All')
    expect(wrapper.find('[data-testid="filter-unit"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="filter-q"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="filter-reset"]').text()).toBe('Reset (2)')

    const clean = await mountBar()
    expect(clean.find('[data-testid="filter-reset"]').exists()).toBe(false)
  })

  test('picks an option of a list', async () => {
    const wrapper = await mountBar()
    await openChip(wrapper, 'line')
    document.body.querySelector<HTMLElement>('[data-testid="filter-option-b"]')!.click()
    await flushPromises()
    expect(lastValue(wrapper)).toEqual({ ...empty, line: 'b' })
  })

  test('ticks several options, in the order of the list', async () => {
    const wrapper = await mountBar({ ...empty, products: ['z'] })
    await openChip(wrapper, 'products')
    const boxes = [...document.body.querySelectorAll<HTMLElement>('.core-filter-bar__options [role="checkbox"], .core-filter-bar__options input[type="checkbox"]')]
    expect(boxes).toHaveLength(3)
    boxes[0].click()
    await flushPromises()
    expect(lastValue(wrapper).products).toEqual(['x', 'z'])
  })

  test('takes a ready-made range or its days, and writes the range on the chip', async () => {
    const wrapper = await mountBar()
    await openChip(wrapper, 'horizon')
    const preset = [...document.body.querySelectorAll<HTMLButtonElement>('.core-filter-bar__preset')][0]
    preset.click()
    await flushPromises()
    expect(lastValue(wrapper).horizon).toEqual({ from: '2026-01-01', to: '2026-03-31' })

    const from = document.body.querySelector<HTMLInputElement>('[data-testid="filter-horizon-from"] input, input[data-testid="filter-horizon-from"]')!
    from.value = '2026-02-01'
    from.dispatchEvent(new Event('input'))
    from.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(lastValue(wrapper).horizon).toEqual({ from: '2026-02-01', to: null })

    await wrapper.setProps({ modelValue: { ...empty, horizon: { from: '2026-01-01', to: '2026-03-31' } } })
    expect(wrapper.get('[data-testid="filter-horizon"]').text()).toContain('First quarter')
    await wrapper.setProps({ modelValue: { ...empty, horizon: { from: '2026-02-01', to: '2026-02-28' } } })
    expect(wrapper.get('[data-testid="filter-horizon"]').text()).toContain('Feb 1, 2026 – Feb 28, 2026')
    await wrapper.setProps({ modelValue: { ...empty, horizon: { from: '2026-02-01', to: null } } })
    expect(wrapper.get('[data-testid="filter-horizon"]').text()).toContain('From Feb 1, 2026')
  })

  test('switches a segmented filter', async () => {
    const wrapper = await mountBar()
    const hours = [...wrapper.get('[data-testid="filter-unit"]').findAll('button')].find(
      (button) => button.text() === 'Hours',
    )!
    await hours.trigger('click')
    expect(lastValue(wrapper).unit).toBe('h')
  })

  test('searches once the user stops typing', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = await mountBar()
      const input = wrapper.get('[data-testid="filter-q"] input')
      await input.setValue('north')
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
      vi.advanceTimersByTime(400)
      await nextTick()
      expect(lastValue(wrapper).q).toBe('north')
    } finally {
      vi.useRealTimers()
    }
  })

  test('goes back to the defaults on reset', async () => {
    const wrapper = await mountBar({ ...empty, line: 'b', unit: 'h' }, { defaults: { unit: 'h' } })
    expect(wrapper.get('[data-testid="filter-reset"]').text()).toBe('Reset (1)')
    await wrapper.get('[data-testid="filter-reset"]').trigger('click')
    expect(lastValue(wrapper)).toEqual({ ...empty, unit: 'h' })
    expect(wrapper.emitted('reset')).toHaveLength(1)
  })
})

describe('CoreMap', () => {
  const points = [
    { id: 1, lat: 40, lng: -3, label: 'Depot <b>1</b>', detail: 'North · 420 u', tone: 'danger' as const },
    { id: 2, lat: 41, lng: 2, label: 'Depot 2', color: '#123456', size: 20 },
    { id: 3, lat: Number.NaN, lng: 0, label: 'No place' },
  ]
  const routes = [{ id: 'r1', label: 'Route 1', path: [[40, -3], [41, 2]] as [number, number][], dashed: true }]

  /** The layer group the last map drew into. */
  const drawn: { group: any } = { group: null }

  beforeEach(() => {
    const original = leaflet.L.layerGroup
    leaflet.L.layerGroup = () => {
      const group = original()
      drawn.group = group
      return group
    }
    return () => {
      leaflet.L.layerGroup = original
    }
  })

  function mountMap(props: Record<string, unknown> = {}, slots: Record<string, any> = {}) {
    const wrapper = mount(CoreMap, {
      props: { points, routes, ...props },
      slots,
      global: { plugins: [createEnI18n()] },
    })
    return { wrapper, map: leaflet.state.maps.at(-1) }
  }

  const markersIn = () => drawn.group.layers.filter((item: any) => item.kind === 'point')
  const linesIn = () => drawn.group.layers.filter((item: any) => item.kind === 'route')

  test('draws the points in their colours and the routes, leaving out points with no place', () => {
    mountMap()
    const [first, second] = markersIn()
    expect(markersIn()).toHaveLength(2)
    expect(first.style).toMatchObject({ fillColor: palette.danger, radius: 6 })
    expect(second.style).toMatchObject({ fillColor: '#123456', radius: 10 })
    expect(linesIn()[0].style).toMatchObject({ color: palette.series[0], dashArray: '8 8' })
  })

  test('writes the hover text as text, never as HTML', () => {
    mountMap()
    const tooltip = markersIn()[0].tooltip as HTMLElement
    expect(tooltip.querySelector('strong')!.textContent).toBe('Depot <b>1</b>')
    expect(tooltip.querySelector('b')).toBeNull()
    expect(tooltip.textContent).toContain('North · 420 u')
  })

  test('picks a point or a route on click, and lets it go on a second click', async () => {
    const { wrapper } = mountMap()
    markersIn()[1].handlers.click()
    expect(wrapper.emitted('update:selected')?.[0]).toEqual([2])
    await wrapper.setProps({ selected: 2 })
    markersIn()[1].handlers.click()
    expect(wrapper.emitted('update:selected')?.[1]).toEqual([null])
    linesIn()[0].handlers.click()
    expect(wrapper.emitted('update:selected')?.[2]).toEqual(['r1'])
  })

  test('draws the picked point larger, above the others', async () => {
    const { wrapper } = mountMap()
    await wrapper.setProps({ selected: 1 })
    const [picked, other] = markersIn()
    expect(picked.style).toMatchObject({ radius: 9, color: palette.text, weight: 3 })
    expect(other.style).toMatchObject({ radius: 10, color: palette.surface })
    expect(picked.bringToFront).toHaveBeenCalled()
  })

  test('fits the view to what is drawn, or to the bounds, or to the world', async () => {
    const many = mountMap()
    expect(many.map.fitBounds).toHaveBeenCalledWith(
      { places: [[40, -3], [41, 2], [40, -3], [41, 2]] },
      { padding: [28, 28], maxZoom: 14 },
    )

    const one = mountMap({ points: [points[0]], routes: [], maxFitZoom: 11 })
    expect(one.map.setView).toHaveBeenCalledWith([40, -3], 11)

    const bounds: [[number, number], [number, number]] = [[36, -10], [44, 4]]
    const none = mountMap({ points: [], routes: [], bounds })
    expect(none.map.fitBounds).toHaveBeenCalledWith({ places: bounds }, { padding: [8, 8] })

    const world = mountMap({ points: [], routes: [] })
    expect(world.map.setView).toHaveBeenCalledWith([20, 0], 2)
  })

  test('waits for a size before fitting the view', () => {
    leaflet.state.size = { x: 0, y: 0 }
    const { map } = mountMap()
    expect(map.fitBounds).not.toHaveBeenCalled()
  })

  test('opens the detail of the picked point, and closes it with its button or Escape', async () => {
    const { wrapper } = mountMap(
      { selected: 1 },
      { detail: ({ point }: { point: { label: string } | null }) => h('p', { class: 'detail' }, point?.label) },
    )
    expect(wrapper.get('.detail').text()).toBe('Depot <b>1</b>')
    await wrapper.get('.core-map__close').trigger('click')
    expect(wrapper.emitted('update:selected')?.[0]).toEqual([null])
    await wrapper.trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('update:selected')?.[1]).toEqual([null])
  })

  test('draws again when the points change, centres on a point, and lets go of Leaflet when it leaves', async () => {
    const { wrapper, map } = mountMap()
    await wrapper.setProps({ points: [points[1]] })
    expect(markersIn()).toHaveLength(1)

    ;(wrapper.vm as unknown as { focus: (id: number) => void }).focus(2)
    expect(map.setView).toHaveBeenLastCalledWith([41, 2], 12)

    wrapper.unmount()
    expect(map.remove).toHaveBeenCalled()
  })

  test('shows its legend over the map', () => {
    const { wrapper } = mountMap({ legend: [{ key: 'low', label: 'Low stock', color: '#b43c31' }] })
    expect(wrapper.get('.core-map__legend').text()).toContain('Low stock')
  })
})
