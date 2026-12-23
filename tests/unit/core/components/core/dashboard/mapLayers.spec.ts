import { afterEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import CoreMap from '@cornflow-ui/core/components/core/dashboard/CoreMap.vue'
import CoreMapAreas from '@cornflow-ui/core/components/core/dashboard/CoreMapAreas.vue'
import CoreMapHeat from '@cornflow-ui/core/components/core/dashboard/CoreMapHeat.vue'
import CoreMapPoints from '@cornflow-ui/core/components/core/dashboard/CoreMapPoints.vue'
import CoreMapRoutes from '@cornflow-ui/core/components/core/dashboard/CoreMapRoutes.vue'
import {
  CORE_MAP_TILES,
  alongPath,
  clusterItems,
  distance,
  flattenPlaces,
  mixColor,
  safeIcon,
  sameSelection,
  scaleColors,
  selectedIn,
  selectionOf,
  useCoreMap,
  valueColor,
} from '@cornflow-ui/core/components/core/dashboard/mapModel'
import { readChartPalette } from '@cornflow-ui/core/composables/useChartTheme'
import { createEnI18n } from '../data-table/i18nEn'

/**
 * A stand-in for Leaflet that keeps what each layer was asked to draw. Screen positions are the
 * place times ten (x from the longitude, y from the latitude), so places a little apart are close.
 */
const leaflet = vi.hoisted(() => {
  const state = { maps: [] as any[], size: { x: 400, y: 300 }, zoom: 5 }

  class Layer {
    kind = 'layer'
    at: unknown
    options: Record<string, any>
    tooltip: { content: HTMLElement; options: Record<string, unknown> } | null = null
    handlers: Record<string, () => void> = {}
    parent: any = null
    constructor(at?: unknown, options: Record<string, any> = {}) {
      this.at = at
      this.options = options
    }
    get style() {
      return this.options
    }
    setStyle(next: Record<string, unknown>) {
      this.options = { ...this.options, ...next }
      return this
    }
    bindTooltip(content: HTMLElement, options: Record<string, unknown> = {}) {
      this.tooltip = { content, options }
      return this
    }
    on(event: string, handler: () => void) {
      this.handlers[event] = handler
      return this
    }
    addTo(target: any) {
      target.addLayer(this)
      return this
    }
    remove() {
      this.parent?.removeLayer(this)
      return this
    }
    bringToFront = vi.fn()
    setBounds(bounds: unknown) {
      this.at = bounds
      return this
    }
  }
  class CircleMarker extends Layer {
    kind = 'circle'
  }
  class Marker extends Layer {
    kind = 'marker'
  }
  class Polyline extends Layer {
    kind = 'line'
  }
  class LayerGroup extends Layer {
    kind = 'group'
    layers: any[] = []
    addLayer(layer: any) {
      if (this.layers.includes(layer)) return this
      layer.parent = this
      this.layers.push(layer)
      if (this.parent && layer.onAdd) layer.onAdd(this.parent)
      return this
    }
    removeLayer(layer: any) {
      this.layers = this.layers.filter((item) => item !== layer)
      return this
    }
    clearLayers() {
      this.layers = []
      return this
    }
  }

  const bounds = (a: any, b?: any) => {
    const places: [number, number][] = b ? [toPlace(a), toPlace(b)] : a
    const lats = places.map((place) => place[0])
    const lngs = places.map((place) => place[1])
    return {
      places,
      contains: ([lat, lng]: [number, number]) =>
        lat >= Math.min(...lats) && lat <= Math.max(...lats) && lng >= Math.min(...lngs) && lng <= Math.max(...lngs),
      getSouth: () => Math.min(...lats),
      getNorth: () => Math.max(...lats),
      getWest: () => Math.min(...lngs),
      getEast: () => Math.max(...lngs),
    }
  }
  const toPlace = (place: any): [number, number] => (Array.isArray(place) ? place : [place.lat, place.lng])
  const point = (x: number, y: number) => ({
    x,
    y,
    distanceTo: (other: { x: number; y: number }) => Math.hypot(other.x - x, other.y - y),
  })

  const L = {
    Layer,
    CircleMarker,
    Marker,
    map: (element: HTMLElement, options: unknown) => {
      const handlers: Record<string, ((event?: any) => void)[]> = {}
      const map: any = {
        element,
        options,
        layers: [] as any[],
        handlers,
        panes: {} as Record<string, HTMLElement>,
        getSize: () => state.size,
        getZoom: () => state.zoom,
        project: ([lat, lng]: [number, number]) => point(lng * 10, lat * 10),
        latLngToLayerPoint: (place: any) => point(toPlace(place)[1] * 10, toPlace(place)[0] * 10),
        latLngToContainerPoint: (place: any) => point(toPlace(place)[1] * 10, toPlace(place)[0] * 10),
        layerPointToLatLng: ({ x, y }: { x: number; y: number }) => [y / 10, x / 10],
        containerPointToLayerPoint: () => point(0, 0),
        createPane: (name: string) => {
          map.panes[name] = document.createElement('div')
          return map.panes[name]
        },
        getPane: (name: string) => map.panes[name],
        on: (events: string, handler: (event?: any) => void) => {
          for (const event of events.split(' ')) (handlers[event] ??= []).push(handler)
          return map
        },
        off: (events: string, handler: (event?: any) => void) => {
          for (const event of events.split(' ')) handlers[event] = (handlers[event] ?? []).filter((item) => item !== handler)
          return map
        },
        fire: (event: string, payload?: unknown) => (handlers[event] ?? []).forEach((handler) => handler(payload)),
        addLayer: (layer: any) => {
          if (map.layers.includes(layer)) return map
          layer.parent = map
          map.layers.push(layer)
          layer.layers?.forEach((child: any) => child.onAdd?.(map))
          return map
        },
        removeLayer: (layer: any) => {
          map.layers = map.layers.filter((item: any) => item !== layer)
          return map
        },
        dragging: { enable: vi.fn(), disable: vi.fn() },
        setView: vi.fn(),
        fitBounds: vi.fn(),
        zoomIn: vi.fn(),
        zoomOut: vi.fn(),
        invalidateSize: vi.fn(),
        remove: vi.fn(),
      }
      state.maps.push(map)
      return map
    },
    tileLayer: (url: string, options: unknown) => {
      const tiles = new Layer(url, options as Record<string, any>)
      tiles.kind = 'tiles'
      return tiles
    },
    layerGroup: () => new LayerGroup(),
    circleMarker: (at: unknown, options: Record<string, any>) => new CircleMarker(at, options),
    marker: (at: unknown, options: Record<string, any>) => new Marker(at, options),
    polyline: (at: unknown, options: Record<string, any>) => new Polyline(at, options),
    polygon: (at: unknown, options: Record<string, any>) => Object.assign(new Polyline(at, options), { kind: 'polygon' }),
    circle: (at: unknown, options: Record<string, any>) => Object.assign(new Layer(at, options), { kind: 'disc' }),
    rectangle: (at: unknown, options: Record<string, any>) => Object.assign(new Layer(at, options), { kind: 'rectangle' }),
    divIcon: (options: Record<string, unknown>) => options,
    latLngBounds: bounds,
    point,
    DomUtil: {
      create: (tag: string, className: string) => Object.assign(document.createElement(tag), { className }),
      setPosition: vi.fn(),
    },
  }
  return { state, L }
})

vi.mock('leaflet', () => ({ default: leaflet.L }))
vi.mock('leaflet/dist/leaflet.css', () => ({}))

afterEach(() => {
  leaflet.state.maps = []
  leaflet.state.size = { x: 400, y: 300 }
  leaflet.state.zoom = 5
})

const palette = readChartPalette()

/** What the last map holds: its tiles, and the groups of its layers, in the order they joined. */
function drawn() {
  const map = leaflet.state.maps.at(-1)
  const groups = map.layers.filter((layer: any) => layer.kind === 'group')
  const all = groups.flatMap((group: any) => group.layers)
  return {
    map,
    groups,
    tiles: map.layers.filter((layer: any) => layer.kind === 'tiles'),
    of: (kind: string) => all.filter((layer: any) => layer.kind === kind),
  }
}

function mountMap(props: Record<string, unknown> = {}, slots: Record<string, any> = {}) {
  const wrapper = mount(CoreMap, {
    props,
    slots,
    global: { plugins: [createEnI18n()] },
    attachTo: document.body,
  })
  return { wrapper, map: leaflet.state.maps.at(-1) }
}

describe('mapModel', () => {
  test('picks an item by its id, or by its layer and id when the layer has a name', () => {
    expect(selectionOf(1)).toBe(1)
    expect(selectionOf(1, 'depots')).toEqual({ layer: 'depots', id: 1 })

    expect(selectedIn(1)).toBe(1)
    expect(selectedIn(1, 'depots')).toBe(1)
    expect(selectedIn({ layer: 'depots', id: 1 }, 'depots')).toBe(1)
    expect(selectedIn({ layer: 'depots', id: 1 }, 'clients')).toBeNull()
    expect(selectedIn({ layer: 'depots', id: 1 })).toBeNull()
    expect(selectedIn(null, 'depots')).toBeNull()

    expect(sameSelection({ layer: 'depots', id: 1 }, { layer: 'depots', id: '1' })).toBe(true)
    expect(sameSelection({ layer: 'depots', id: 1 }, { layer: 'clients', id: 1 })).toBe(false)
    expect(sameSelection({ layer: 'depots', id: 1 }, 1)).toBe(false)
    expect(sameSelection(2, '2')).toBe(true)
    expect(sameSelection(null, 2)).toBe(false)
  })

  test('gathers the items that fall in the same square on screen', () => {
    const items = [
      { id: 1, lat: 1, lng: 1 },
      { id: 2, lat: 1.5, lng: 1.2 },
      { id: 3, lat: 9, lng: 9 },
    ]
    const clusters = clusterItems(items, ({ lat, lng }) => ({ x: lng * 10, y: lat * 10 }), 64)
    expect(clusters.map((cluster) => cluster.items.map((item) => item.id))).toEqual([[1, 2], [3]])
    expect(clusters[0].lat).toBeCloseTo(1.25)
  })

  test('finds the place a share of the way along a route, and what was travelled to it', () => {
    const path: [number, number][] = [[0, 0], [0, 1], [0, 3]]
    expect(distance([0, 0], [0, 1])).toBeCloseTo(111_195, -2)
    const { at, travelled } = alongPath(path, 0.5)
    expect(at[0]).toBeCloseTo(0)
    expect(at[1]).toBeCloseTo(1.5)
    expect(travelled).toEqual([[0, 0], [0, 1], at])
    expect(alongPath(path, 2).at).toEqual([0, 3])
  })

  test('mixes colours and colours a value on its scale', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mixColor('#000', 'rgb(255, 0, 0)', 1)).toBe('#ff0000')
    expect(mixColor('var(--x)', '#123456', 0.5)).toBe('#123456')
    const [soft, strong] = scaleColors(palette, false)
    expect(valueColor(palette, 0, { min: 0, max: 10 })).toBe(soft)
    expect(valueColor(palette, 10, { min: 0, max: 10 })).toBe(strong)
    const [strongLow, , , strongHigh] = scaleColors(palette, true)
    expect(valueColor(palette, -5, { min: -5, max: 5, midpoint: 0 })).toBe(strongLow)
    expect(valueColor(palette, 5, { min: -5, max: 5, midpoint: 0 })).toBe(strongHigh)
  })

  test('flattens nested places and keeps only icon names as icons', () => {
    expect(flattenPlaces([[[1, 2], [3, 4]], [[5, 6]]])).toEqual([[1, 2], [3, 4], [5, 6]])
    expect(safeIcon('mdi-truck')).toBe('mdi-truck')
    expect(safeIcon('mdi-x" onclick="1')).toBe('')
  })

  test('a layer outside a map says where it goes', () => {
    const Lost = defineComponent({
      setup() {
        useCoreMap()
        return () => null
      },
    })
    expect(() => mount(Lost)).toThrow('A map layer goes inside a CoreMap.')
  })
})

describe('CoreMap with points and routes', () => {
  const points = [
    { id: 1, lat: 40, lng: -3, label: 'Depot <b>1</b>', detail: 'North · 420 u', tone: 'danger' as const },
    { id: 2, lat: 41, lng: 2, label: 'Depot 2', color: '#123456', size: 20 },
    { id: 3, lat: Number.NaN, lng: 0, label: 'No place' },
  ]
  const routes = [{ id: 'r1', label: 'Route 1', path: [[40, -3], [41, 2]] as [number, number][], dashed: true }]

  test('draws the points in their colours and the routes, leaving out points with no place', async () => {
    mountMap({ points, routes })
    await flushPromises()
    const [first, second] = drawn().of('circle')
    expect(drawn().of('circle')).toHaveLength(2)
    expect(first.style).toMatchObject({ fillColor: palette.danger, radius: 6, pane: 'core-points' })
    expect(second.style).toMatchObject({ fillColor: '#123456', radius: 10 })
    expect(drawn().of('line')[0].style).toMatchObject({ color: palette.series[0], dashArray: '8 8', pane: 'core-routes' })
  })

  test('writes the hover text as text, never as HTML', async () => {
    mountMap({ points })
    await flushPromises()
    const tooltip = drawn().of('circle')[0].tooltip.content as HTMLElement
    expect(tooltip.querySelector('strong')!.textContent).toBe('Depot <b>1</b>')
    expect(tooltip.querySelector('b')).toBeNull()
    expect(tooltip.textContent).toContain('North · 420 u')
  })

  test('picks a point or a route on click, and lets it go on a second click', async () => {
    const { wrapper } = mountMap({ points, routes })
    await flushPromises()
    drawn().of('circle')[1].handlers.click()
    expect(wrapper.emitted('update:selected')?.[0]).toEqual([2])
    await wrapper.setProps({ selected: 2 })
    drawn().of('circle')[1].handlers.click()
    expect(wrapper.emitted('update:selected')?.[1]).toEqual([null])
    drawn().of('line')[0].handlers.click()
    expect(wrapper.emitted('update:selected')?.[2]).toEqual(['r1'])
  })

  test('draws the picked point larger, above the others', async () => {
    const { wrapper } = mountMap({ points })
    await wrapper.setProps({ selected: 1 })
    await flushPromises()
    const [picked, other] = drawn().of('circle')
    expect(picked.style).toMatchObject({ radius: 9, color: palette.text, weight: 3 })
    expect(other.style).toMatchObject({ radius: 10, color: palette.surface })
    expect(picked.bringToFront).toHaveBeenCalled()
  })

  test('fits the view to what is drawn, or to the bounds, or to the world', () => {
    const many = mountMap({ points, routes })
    expect(many.map.fitBounds).toHaveBeenCalledWith(
      expect.objectContaining({ places: [[40, -3], [41, 2], [40, -3], [41, 2]] }),
      { padding: [28, 28], maxZoom: 14 },
    )

    const one = mountMap({ points: [points[0]], maxFitZoom: 11 })
    expect(one.map.setView).toHaveBeenCalledWith([40, -3], 11)

    const bounds: [[number, number], [number, number]] = [[36, -10], [44, 4]]
    const none = mountMap({ bounds })
    expect(none.map.fitBounds).toHaveBeenCalledWith(expect.objectContaining({ places: bounds }), { padding: [8, 8] })

    const world = mountMap()
    expect(world.map.setView).toHaveBeenCalledWith([20, 0], 2)
  })

  test('waits for a size before fitting the view', () => {
    leaflet.state.size = { x: 0, y: 0 }
    const { map } = mountMap({ points })
    expect(map.fitBounds).not.toHaveBeenCalled()
  })

  test('opens the detail of the picked point, and closes it with its button or Escape', async () => {
    const { wrapper } = mountMap(
      { points, selected: 1 },
      { detail: ({ point }: { point: { label: string } | null }) => h('p', { class: 'detail' }, point?.label) },
    )
    await flushPromises()
    expect(wrapper.get('.detail').text()).toBe('Depot <b>1</b>')
    await wrapper.get('.core-map__close').trigger('click')
    expect(wrapper.emitted('update:selected')?.[0]).toEqual([null])
    await wrapper.trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('update:selected')?.[1]).toEqual([null])
  })

  test('draws again and fits when the points change, centres on a point, and lets go of Leaflet', async () => {
    const { wrapper, map } = mountMap({ points })
    await wrapper.setProps({ points: [points[1]] })
    await flushPromises()
    expect(drawn().of('circle')).toHaveLength(1)
    expect(map.setView).toHaveBeenLastCalledWith([41, 2], 14)

    ;(wrapper.vm as unknown as { focus: (id: number) => void }).focus(2)
    expect(map.setView).toHaveBeenLastCalledWith([41, 2], 12)

    wrapper.unmount()
    expect(map.remove).toHaveBeenCalled()
  })

  test('zooms with its own tools and shows everything again', async () => {
    const { wrapper, map } = mountMap({ points })
    const tools = wrapper.findAll('.core-map__tool')
    await tools[0].trigger('click')
    await tools[1].trigger('click')
    expect(map.zoomIn).toHaveBeenCalled()
    expect(map.zoomOut).toHaveBeenCalled()
    map.fitBounds.mockClear()
    await tools[2].trigger('click')
    expect(map.fitBounds).toHaveBeenCalled()
    expect(map.options).toMatchObject({ zoomControl: false })
  })

  test('shows its legend over the map', () => {
    const { wrapper } = mountMap({ legend: [{ key: 'low', label: 'Low stock', color: '#b43c31' }] })
    expect(wrapper.get('.core-map__legend').text()).toContain('Low stock')
  })
})

describe('map layers', () => {
  const layered = (layers: () => any[], props: Record<string, unknown> = {}, slots: Record<string, any> = {}) =>
    mountMap(props, { default: layers, ...slots })

  test('draws a point with an icon as a pin, and keeps labels written beside the points', async () => {
    layered(() => [
      h(CoreMapPoints, {
        labels: true,
        points: [
          { id: 'a', lat: 40, lng: -3, label: 'Depot A', icon: 'mdi-warehouse' },
          { id: 'b', lat: 41, lng: 2, label: 'Depot B', icon: 'mdi-x" onclick="1' },
        ],
      }),
    ])
    await flushPromises()
    const [pin] = drawn().of('marker')
    const element = pin.options.icon.html as HTMLElement
    expect(element.classList).toContain('core-map-pin')
    expect(element.querySelector('i')!.className).toBe('mdi mdi-warehouse')
    expect(pin.tooltip.options).toMatchObject({ permanent: true, direction: 'right' })
    expect(drawn().of('circle')).toHaveLength(1)
  })

  test('gathers close points in a bubble that zooms into them, and never hides the picked one', async () => {
    const points = [
      { id: 1, lat: 40, lng: 1 },
      { id: 2, lat: 40.1, lng: 1.1 },
      { id: 3, lat: 40.2, lng: 1.2 },
      { id: 4, lat: 30, lng: 30 },
    ]
    const { wrapper, map } = layered(() => [h(CoreMapPoints, { points, cluster: true })], { selected: 3 })
    await flushPromises()
    const [bubble] = drawn().of('marker')
    expect((bubble.options.icon.html as HTMLElement).textContent).toBe('2')
    expect(bubble.options.title).toBe('2 places')
    expect(drawn().of('circle')).toHaveLength(2)
    bubble.handlers.click()
    expect(map.fitBounds).toHaveBeenLastCalledWith(
      expect.objectContaining({ places: [[40, 1], [40.1, 1.1]] }),
      { padding: [48, 48], maxZoom: 15 },
    )
    leaflet.state.zoom = 15
    map.fire('zoomend')
    expect(drawn().of('marker')).toHaveLength(0)
    expect(drawn().of('circle')).toHaveLength(4)
    expect(wrapper.exists()).toBe(true)
  })

  test('draws the part of a route travelled, the vehicle where it is, arrows and flowing dashes', async () => {
    layered(() => [
      h(CoreMapRoutes, {
        arrows: true,
        animated: true,
        routes: [{ id: 't', label: 'Trip', path: [[0, 0], [0, 40]], progress: 0.25, icon: 'mdi-truck-fast' }],
      }),
    ])
    await flushPromises()
    const [faint, travelled] = drawn().of('line')
    expect(faint.style).toMatchObject({ opacity: 0.35, dashArray: '2 8' })
    expect(travelled.style).toMatchObject({ dashArray: '10 12', className: 'core-map-route--flow' })
    expect(travelled.at.at(-1)[1]).toBeCloseTo(10)
    const markers = drawn().of('marker')
    const vehicle = markers.find((marker: any) => marker.options.title === 'Trip')
    expect((vehicle.options.icon.html as HTMLElement).querySelector('i')!.className).toBe('mdi mdi-truck-fast')
    const arrows = markers.filter((marker: any) => marker.options.interactive === false)
    expect(arrows).toHaveLength(4)
  })

  test('colours areas by their figure and shows the scale in the legend', async () => {
    const { wrapper } = layered(() => [
      h(CoreMapAreas, {
        scaleLabel: 'Demand',
        formatter: (value: number) => `${value} u`,
        areas: [
          { id: 'low', label: 'Low', value: 10, polygon: [[0, 0], [0, 1], [1, 1]] },
          { id: 'high', label: 'High', value: 30, polygon: [[2, 2], [2, 3], [3, 3]] },
          { id: 'reach', center: [5, 5], radius: 1000, tone: 'info' },
        ],
      }),
    ])
    await flushPromises()
    const [low, high] = drawn().of('polygon')
    const [soft, strong] = scaleColors(palette, false)
    expect(low.style).toMatchObject({ fillColor: soft, pane: 'core-areas' })
    expect(high.style).toMatchObject({ fillColor: strong })
    expect(high.tooltip.content.textContent).toContain('Demand: 30 u')
    expect(drawn().of('disc')[0].style).toMatchObject({ radius: 1000, fillColor: palette.primary })
    const scale = wrapper.get('.core-map__scale')
    expect(scale.text()).toContain('Demand')
    expect(scale.text()).toContain('10 u')
    expect(scale.text()).toContain('30 u')
  })

  test('reads regions from GeoJSON, with their figures by id', async () => {
    layered(() => [
      h(CoreMapAreas, {
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              properties: { code: 'n', name: 'North' },
              geometry: { type: 'Polygon', coordinates: [[[1, 40], [2, 40], [2, 41]]] },
            },
            {
              id: 's',
              properties: { name: 'South' },
              geometry: { type: 'MultiPolygon', coordinates: [[[[1, 30], [2, 30], [2, 31]]]] },
            },
            { properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } },
          ],
        },
        idKey: 'code',
        values: { n: 5, s: 9 },
      }),
    ])
    await flushPromises()
    const [north, south] = drawn().of('polygon')
    expect(drawn().of('polygon')).toHaveLength(2)
    expect(north.at).toEqual([[[40, 1], [40, 2], [41, 2]]])
    expect(south.at).toEqual([[[[30, 1], [30, 2], [31, 2]]]])
    expect(north.tooltip.content.textContent).toContain('North')
    expect(south.style.fillColor).toBe(scaleColors(palette, false)[1])
  })

  test('adds a heat map and its scale from low to high', async () => {
    const { wrapper } = layered(() => [
      h(CoreMapHeat, { scaleLabel: 'Orders', points: [{ lat: 1, lng: 1, weight: 3 }, { lat: 2, lng: 2 }] }),
    ])
    await flushPromises()
    expect(drawn().groups[0].layers).toHaveLength(1)
    expect(drawn().map.panes['core-heat'].querySelector('canvas.core-map-heat')).not.toBeNull()
    const scale = wrapper.get('.core-map__scale')
    expect(scale.text()).toContain('Orders')
    expect(scale.text()).toContain('Low')
    expect(scale.text()).toContain('High')
  })

  test('shows and hides the named layers, and switches the base map, from the layer switch', async () => {
    const { wrapper } = layered(
      () => [
        h(CoreMapPoints, { label: 'Clients', points: [{ id: 1, lat: 1, lng: 1 }] }),
        h(CoreMapPoints, { label: 'Depots', points: [{ id: 2, lat: 2, lng: 2 }], visible: false }),
        h(CoreMapPoints, { points: [{ id: 3, lat: 3, lng: 3 }] }),
      ],
      { controls: ['layers'], baseMaps: [CORE_MAP_TILES.streets, CORE_MAP_TILES.satellite] },
    )
    await flushPromises()
    expect(drawn().groups).toHaveLength(2)
    expect(drawn().tiles[0].at).toBe(CORE_MAP_TILES.streets.url)

    await wrapper.get('[data-tool="layers"]').trigger('click')
    await flushPromises()
    const boxes = [...document.body.querySelectorAll<HTMLElement>('.core-map__layer')]
    expect(boxes.map((box) => box.textContent?.trim())).toEqual(['Clients', 'Depots'])
    expect(boxes.map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'false'])
    boxes[1].click()
    await flushPromises()
    expect(drawn().groups).toHaveLength(3)

    document.body.querySelectorAll<HTMLElement>('.core-map__base')[1].click()
    await flushPromises()
    expect(drawn().tiles.map((tiles: any) => tiles.at)).toEqual([CORE_MAP_TILES.satellite.url])
    expect(wrapper.classes()).toContain('has-dark-tiles')
  })

  test('picks the points and areas inside a rectangle, and clears it', async () => {
    const { wrapper, map } = layered(
      () => [
        h(CoreMapPoints, { points: [{ id: 'in', lat: 1, lng: 1 }, { id: 'out', lat: 9, lng: 9 }] }),
        h(CoreMapAreas, { areas: [{ id: 'zone', polygon: [[0, 0], [0, 2], [2, 2], [2, 0]] }] }),
      ],
      { controls: ['area'] },
    )
    await flushPromises()
    await wrapper.get('[data-tool="area"]').trigger('click')
    expect(map.dragging.disable).toHaveBeenCalled()
    map.fire('mousedown', { latlng: { lat: 0, lng: 0 } })
    map.fire('mousemove', { latlng: { lat: 2, lng: 2 } })
    map.fire('mouseup', { latlng: { lat: 3, lng: 3 } })
    expect(map.dragging.enable).toHaveBeenCalled()
    expect(wrapper.emitted('select-area')?.[0]).toEqual([
      {
        bounds: [[0, 0], [3, 3]],
        ids: ['in', 'zone'],
        items: [{ layer: null, id: 'in' }, { layer: null, id: 'zone' }],
      },
    ])
    await nextTick()
    expect(wrapper.get('[data-tool="area"]').attributes('aria-pressed')).toBe('true')
    await wrapper.get('[data-tool="area"]').trigger('click')
    expect(wrapper.emitted('select-area')?.[1]).toEqual([null])
  })

  test('keeps apart the items of named layers that share an id', async () => {
    const { wrapper } = layered(
      () => [
        h(CoreMapPoints, { name: 'clients', points: [{ id: 1, lat: 1, lng: 1, label: 'Client 1' }] }),
        h(CoreMapPoints, { name: 'depots', points: [{ id: 1, lat: 5, lng: 5, label: 'Depot 1' }] }),
      ],
      {},
      { detail: ({ point }: { point: { label: string } | null }) => h('p', { class: 'detail' }, point?.label) },
    )
    await flushPromises()
    drawn().of('circle')[1].handlers.click()
    expect(wrapper.emitted('update:selected')?.[0]).toEqual([{ layer: 'depots', id: 1 }])

    await wrapper.setProps({ selected: { layer: 'depots', id: 1 } })
    await flushPromises()
    expect(wrapper.get('.detail').text()).toBe('Depot 1')
    const [client, depot] = drawn().of('circle')
    expect(depot.style).toMatchObject({ weight: 3 })
    expect(client.style).not.toMatchObject({ weight: 3 })

    // A second click on the same item lets it go; the client with the same id is another item.
    depot.handlers.click()
    expect(wrapper.emitted('update:selected')?.[1]).toEqual([null])
    client.handlers.click()
    expect(wrapper.emitted('update:selected')?.[2]).toEqual([{ layer: 'clients', id: 1 }])
  })

  test('tells the layer of each item inside the area picked', async () => {
    const { wrapper, map } = layered(
      () => [
        h(CoreMapPoints, { name: 'clients', points: [{ id: 1, lat: 1, lng: 1 }] }),
        h(CoreMapPoints, { name: 'depots', points: [{ id: 1, lat: 1.5, lng: 1.5 }] }),
      ],
      { controls: ['area'] },
    )
    await flushPromises()
    await wrapper.get('[data-tool="area"]').trigger('click')
    map.fire('mousedown', { latlng: { lat: 0, lng: 0 } })
    map.fire('mouseup', { latlng: { lat: 3, lng: 3 } })
    expect(wrapper.emitted('select-area')?.[0]?.[0]).toMatchObject({
      ids: [1, 1],
      items: [{ layer: 'clients', id: 1 }, { layer: 'depots', id: 1 }],
    })
  })

  test('goes full screen and back', async () => {
    const { wrapper } = mountMap({ controls: ['fullscreen'] })
    const request = vi.fn()
    ;(wrapper.element as HTMLElement).requestFullscreen = request
    await wrapper.get('[data-tool="fullscreen"]').trigger('click')
    expect(request).toHaveBeenCalled()
  })

  test('gives the Leaflet map to the page once it exists', () => {
    const { wrapper, map } = mountMap()
    expect(wrapper.emitted('ready')?.[0]).toEqual([map])
    expect((wrapper.vm as unknown as { getMap: () => unknown }).getMap()).toBe(map)
  })
})
