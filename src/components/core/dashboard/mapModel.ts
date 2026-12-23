/**
 * What CoreMap shares with the layers inside it (CoreMapPoints, CoreMapRoutes, CoreMapAreas,
 * CoreMapHeat, or a layer of the application's own), and the sums those layers draw with: points
 * gathered in clusters, a place along a route, the colour of a value on a scale.
 *
 * A layer of its own takes the map with `useCoreMap()`:
 *
 *   const map = useCoreMap()
 *   watch(map.map, (leaflet) => leaflet && L.marker(at).addTo(leaflet), { immediate: true })
 */
import { computed, inject, onBeforeUnmount, watch, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import L from 'leaflet'
import type { ChartPalette } from '@cornflow-ui/core/composables/useChartTheme'

export type CoreMapId = string | number

/**
 * What is picked on the map: the id of an item, or `{ layer, id }` for an item of a layer with a
 * `name`, so items of different layers that share an id stay apart.
 */
export type CoreMapSelection = CoreMapId | { layer: string; id: CoreMapId }
export type CoreMapLatLng = [number, number]

/** A tile server: its URL template, the credit it asks for and its deepest zoom. */
export interface CoreMapTiles {
  url: string
  attribution: string
  maxZoom?: number
  /** The name of the base map in the layer switch. */
  label?: string
  /** Its tiles are dark already (a dark or satellite map): dark mode leaves them as they are. */
  dark?: boolean
  subdomains?: string
}

/**
 * Ready-made base maps. Each server has its own terms of use: an application that uses one keeps
 * its credit and stays within its limits.
 */
export const CORE_MAP_TILES = {
  streets: {
    label: 'Streets',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  light: {
    label: 'Light',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    maxZoom: 20,
    subdomains: 'abcd',
  },
  dark: {
    label: 'Dark',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    maxZoom: 20,
    subdomains: 'abcd',
    dark: true,
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics and the GIS User Community',
    maxZoom: 19,
    dark: true,
  },
} satisfies Record<string, CoreMapTiles>

/** The Leaflet panes the layers draw in, from the bottom up. */
export const MAP_PANES = {
  areas: { name: 'core-areas', zIndex: 405 },
  heat: { name: 'core-heat', zIndex: 415 },
  routes: { name: 'core-routes', zIndex: 425 },
  points: { name: 'core-points', zIndex: 640 },
} as const

/** A colour scale a layer shows in the legend of the map. */
export interface CoreMapScale {
  label?: string
  min: number
  max: number
  /** The colours from `min` to `max`; four around `midpoint` when it has one. */
  colors: string[]
  midpoint?: number
  format?: (value: number) => string
  /** Words for the ends instead of their figures ("Low", "High"). */
  minLabel?: string
  maxLabel?: string
}

/** How a layer shows in the layer switch and the legend: plain values the layer works out. */
export interface CoreMapLayerView {
  /** Its name in the layer switch; layers without one are not listed there. */
  label?: string
  /** A colour for its entry in the layer switch. */
  color?: string
  /** The colour scale it shows in the legend. */
  scale?: CoreMapScaleView | null
}

/** A colour scale as the legend draws it. */
export interface CoreMapScaleView {
  label?: string
  gradient: string
  min: string
  max: string
}

/** The item a layer holds with the id picked, for the detail slot. */
export interface CoreMapPicked {
  kind: string
  item: unknown
}

/**
 * What a layer gives the map to fit the view, centre on an item and pick an area. The map calls
 * these when it needs them, never while it draws.
 */
export interface CoreMapLayerHandle {
  id: string
  /** The layer's `name`, which goes with the ids of its items when it has one. */
  name?: () => string | undefined
  /** The places the view fits to. */
  places: () => CoreMapLatLng[]
  /** The item with that id. */
  find?: (id: CoreMapId) => CoreMapPicked | null
  /** The ids of its items inside an area picked on the map. */
  within?: (bounds: L.LatLngBounds) => CoreMapId[]
}

export interface CoreMapContext {
  /** The Leaflet map, once it exists. */
  map: ShallowRef<L.Map | null>
  palette: Ref<ChartPalette>
  selected: Ref<CoreMapSelection | null>
  /** Picks an item, or lets it go when it is the one picked. */
  pick: (selection: CoreMapSelection) => void
  register: (handle: CoreMapLayerHandle) => () => void
  /** A layer tells how it shows, and which of its items is picked; the map keeps what changed. */
  publish: (id: string, view: CoreMapLayerView) => void
  publishPicked: (id: string, picked: CoreMapPicked | null) => void
  isVisible: (id: string) => boolean
  setVisible: (id: string, visible: boolean) => void
  /** A layer's data changed: the view fits again. */
  changed: () => void
}

export const MAP_CONTEXT: InjectionKey<CoreMapContext> = Symbol('core-map')

/** The map a layer is inside. */
export function useCoreMap(): CoreMapContext {
  const context = inject(MAP_CONTEXT, null)
  if (!context) throw new Error('A map layer goes inside a CoreMap.')
  return context
}

let layerCount = 0

/**
 * The id picked among the items of a layer named `name` (or with no name): a bare id is looked
 * for in every layer, `{ layer, id }` only in the layer with that name.
 */
export function selectedIn(selection: CoreMapSelection | null | undefined, name?: string): CoreMapId | null {
  if (selection == null) return null
  if (typeof selection === 'object') return name !== undefined && selection.layer === name ? selection.id : null
  return selection
}

/** What a click on an item of a layer picks: its id, with the layer's name when it has one. */
export const selectionOf = (id: CoreMapId, name?: string): CoreMapSelection =>
  name === undefined ? id : { layer: name, id }

/** Whether two selections pick the same item. */
export function sameSelection(a: CoreMapSelection | null | undefined, b: CoreMapSelection | null | undefined) {
  if (a == null || b == null) return false
  if (typeof a === 'object' || typeof b === 'object') {
    return typeof a === 'object' && typeof b === 'object' && a.layer === b.layer && sameId(a.id, b.id)
  }
  return sameId(a, b)
}

/**
 * Joins a layer to the map it is inside: the layer draws into the group it gets, which is on the
 * map while the layer is shown (`visible`, or the layer switch). `view` tells the map how the
 * layer shows in the layer switch and the legend; `name` is the layer's, when it has one.
 *
 * `selected` is the id picked among the layer's items, and `pick(id)` picks one of them.
 */
export function useMapLayer(
  kind: string,
  handle: Omit<CoreMapLayerHandle, 'id'> & { view: () => CoreMapLayerView },
  visible: () => boolean,
) {
  const context = useCoreMap()
  const id = `${kind}-${++layerCount}`
  const group = L.layerGroup()
  const { view, ...calls } = handle
  const unregister = context.register({ id, ...calls })
  const selected = computed(() => selectedIn(context.selected.value, calls.name?.()))
  const pick = (itemId: CoreMapId) => context.pick(selectionOf(itemId, calls.name?.()))
  watch(view, (next) => context.publish(id, next), { immediate: true })
  watch(
    () => (selected.value == null ? null : (calls.find?.(selected.value) ?? null)),
    (picked) => context.publishPicked(id, picked),
    { immediate: true },
  )
  watch(visible, (shown) => context.setVisible(id, shown), { immediate: true })
  watch(
    [context.map, () => context.isVisible(id)],
    ([map, shown]) => {
      if (map && shown) group.addTo(map)
      else group.remove()
    },
    { immediate: true },
  )
  onBeforeUnmount(() => {
    group.remove()
    unregister()
  })
  return { context, id, group, selected, pick }
}

/** A colour scale as the legend draws it: the gradient, and its ends written. */
export function scaleView(scale: CoreMapScale): CoreMapScaleView {
  const { colors, midpoint, min, max } = scale
  let gradient = `linear-gradient(to right, ${colors.join(', ')})`
  if (midpoint !== undefined && colors.length === 4 && max > min) {
    const middle = Math.min(100, Math.max(0, ((midpoint - min) / (max - min)) * 100))
    gradient = `linear-gradient(to right, ${colors[0]} 0%, ${colors[1]} ${middle}%, ${colors[2]} ${middle}%, ${colors[3]} 100%)`
  }
  const write = (value: number) => (scale.format ? scale.format(value) : String(value))
  return {
    label: scale.label,
    gradient,
    min: scale.minLabel ?? write(min),
    max: scale.maxLabel ?? write(max),
  }
}

export const sameId = (a: unknown, b: unknown) => a != null && b != null && String(a) === String(b)

export const validPlace = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

/** The hover text, built as nodes so a label is never read as HTML. */
export function mapTooltip(label?: string, detail?: string): HTMLElement | null {
  if (!label && !detail) return null
  const element = document.createElement('div')
  element.className = 'core-map__tooltip'
  if (label) {
    const title = document.createElement('strong')
    title.textContent = label
    element.append(title)
  }
  if (detail) {
    const line = document.createElement('span')
    line.textContent = detail
    element.append(line)
  }
  return element
}

/** Every place in a nested list of places (a ring, a polygon with holes, a multipolygon). */
export function flattenPlaces(value: unknown): CoreMapLatLng[] {
  if (!Array.isArray(value)) return []
  if (typeof value[0] === 'number') return [value as CoreMapLatLng]
  return value.flatMap(flattenPlaces)
}

/** An icon name (`mdi-truck`) that can only be an icon class, never markup. */
export const safeIcon = (icon?: string) => (icon && /^mdi-[a-z0-9-]+$/.test(icon) ? icon : '')

/* Clusters */

export interface MapCluster<T> {
  items: T[]
  lat: number
  lng: number
}

/**
 * Gathers the items that fall in the same square of `radius` px on screen. `project` gives the
 * screen position of an item at the zoom shown.
 */
export function clusterItems<T extends { lat: number; lng: number }>(
  items: T[],
  project: (item: T) => { x: number; y: number },
  radius: number,
): MapCluster<T>[] {
  const cells = new Map<string, T[]>()
  for (const item of items) {
    const { x, y } = project(item)
    const key = `${Math.floor(x / radius)}:${Math.floor(y / radius)}`
    const cell = cells.get(key)
    if (cell) cell.push(item)
    else cells.set(key, [item])
  }
  return [...cells.values()].map((cell) => ({
    items: cell,
    lat: cell.reduce((sum, item) => sum + item.lat, 0) / cell.length,
    lng: cell.reduce((sum, item) => sum + item.lng, 0) / cell.length,
  }))
}

/* Along a route */

const EARTH_RADIUS = 6_371_000
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** The distance between two places, in metres. */
export function distance([lat1, lng1]: CoreMapLatLng, [lat2, lng2]: CoreMapLatLng): number {
  const dLat = radians(lat2 - lat1)
  const dLng = radians(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(a)))
}

/**
 * The place a `share` (0–1) of the way along a path, and the part of the path travelled up to it.
 */
export function alongPath(path: CoreMapLatLng[], share: number): { at: CoreMapLatLng; travelled: CoreMapLatLng[] } {
  if (path.length < 2) return { at: path[0], travelled: path.slice() }
  const legs = path.slice(1).map((place, index) => distance(path[index], place))
  const total = legs.reduce((sum, leg) => sum + leg, 0)
  let left = Math.min(1, Math.max(0, share)) * total
  const travelled: CoreMapLatLng[] = [path[0]]
  for (let index = 0; index < legs.length; index++) {
    const [from, to] = [path[index], path[index + 1]]
    if (left <= legs[index] || index === legs.length - 1) {
      const part = legs[index] ? Math.min(1, left / legs[index]) : 0
      const at: CoreMapLatLng = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]
      travelled.push(at)
      return { at, travelled }
    }
    left -= legs[index]
    travelled.push(to)
  }
  return { at: path[path.length - 1], travelled }
}

/* Colours */

function parseColor(color: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((digit) => digit + digit).join('') : hex[1]
    return [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16)) as [number, number, number]
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(color.trim())
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null
}

/** `share` (0–1) of the way from one colour to another; the second when one cannot be read. */
export function mixColor(from: string, to: string, share: number): string {
  const a = parseColor(from)
  const b = parseColor(to)
  if (!a || !b) return to
  const part = Math.min(1, Math.max(0, share))
  const channel = (index: number) => Math.round(a[index] + (b[index] - a[index]) * part)
  return `#${[0, 1, 2].map((index) => channel(index).toString(16).padStart(2, '0')).join('')}`
}

/** The colours of a value scale: from a soft to a strong primary, or around a midpoint. */
export function scaleColors(palette: ChartPalette, diverging: boolean): string[] {
  const soft = (color: string) => mixColor(palette.surface, color, 0.12)
  const strong = (color: string) => mixColor(palette.surface, color, 0.9)
  return diverging
    ? [strong(palette.primary), soft(palette.primary), soft(palette.danger), strong(palette.danger)]
    : [soft(palette.primary), strong(palette.primary)]
}

/** The colour of a value on a scale from `min` to `max` (around `midpoint` when diverging). */
export function valueColor(
  palette: ChartPalette,
  value: number,
  { min, max, midpoint }: { min: number; max: number; midpoint?: number },
): string {
  if (midpoint === undefined) {
    const share = max > min ? (value - min) / (max - min) : 1
    const [soft, strong] = scaleColors(palette, false)
    return mixColor(soft, strong, share)
  }
  const [strongLow, softLow, softHigh, strongHigh] = scaleColors(palette, true)
  if (value < midpoint) {
    const share = midpoint > min ? (midpoint - value) / (midpoint - min) : 1
    return mixColor(softLow, strongLow, share)
  }
  const share = max > midpoint ? (value - midpoint) / (max - midpoint) : 1
  return mixColor(softHigh, strongHigh, share)
}
