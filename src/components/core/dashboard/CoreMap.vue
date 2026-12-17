<!--
  CoreMap: places on a map (stores, depots, stations) and the routes between them, with one of
  them picked. Drawn with Leaflet on OpenStreetMap tiles; the points are circles in the app's
  colours, so a page can hold hundreds.
  - `points`: `{ id, lat, lng }`, with an optional `label` and `detail` (shown when hovered), a
    `tone` or a `color`, and a `size` in px.
  - `routes`: `{ id, path: [lat, lng][] }`, with an optional `label`, `tone` or `color`, `dashed`.
  - `v-model:selected`: the id of the point or route picked; a click picks it, a second click or
    Escape lets it go. The picked point is drawn larger, above the others.
  - `detail` slot: what the picked item opens, in a panel over the map, with `{ point, route, close }`.
  - The view fits what is drawn whenever it changes; with nothing drawn, it shows `bounds`
    (`[[south, west], [north, east]]`), or the whole world.
  - `legend`: entries drawn in a corner of the map, as CoreChartLegend takes them.
  - `tiles`: another tile server (`{ url, attribution, maxZoom }`) instead of OpenStreetMap.
  - `scroll-zoom`: the mouse wheel zooms; off by default, so the wheel scrolls the page.
  - `focus(id)` (through a template ref) centres the map on a point or a route.
  <CoreMap v-model:selected="store" :points="stores" :routes="routes" :height="420">
    <template #detail="{ point }">{{ point?.label }}</template>
  </CoreMap>
-->
<template>
  <div
    ref="root"
    class="core-map"
    :style="{ height: `${height}px` }"
    @keydown.esc="selected != null && emit('update:selected', null)"
  >
    <div
      ref="container"
      class="core-map__canvas"
      role="region"
      :aria-label="label || undefined"
    />
    <aside
      v-if="selectedItem && $slots.detail"
      class="core-map__detail"
      aria-live="polite"
    >
      <CoreButton
        class="core-map__close"
        variant="icon"
        size="xs"
        icon="mdi-close"
        :aria-label="i18n.global.t('common.close')"
        @click="emit('update:selected', null)"
      />
      <slot
        name="detail"
        :point="selectedItem.kind === 'point' ? selectedItem.item : null"
        :route="selectedItem.kind === 'route' ? selectedItem.item : null"
        :close="() => emit('update:selected', null)"
      />
    </aside>
    <CoreChartLegend
      v-if="legend.length"
      class="core-map__legend"
      :items="legend"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreChartLegend, {
  type CoreChartLegendItem,
} from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'
import { seriesColors, toneColor } from '@cornflow-ui/core/components/core/dashboard/chartModel'
import { useChartTheme } from '@cornflow-ui/core/composables/useChartTheme'
import { i18n } from '@cornflow-ui/core/plugins/i18n'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreMap' })

/** A place on the map. */
export interface CoreMapPoint {
  id: string | number
  lat: number
  lng: number
  label?: string
  detail?: string
  tone?: CoreTone
  color?: string
  /** Diameter in px (12 by default). */
  size?: number
}

/** A line through places on the map. */
export interface CoreMapRoute {
  id: string | number
  path: [number, number][]
  label?: string
  tone?: CoreTone
  color?: string
  dashed?: boolean
}

/** A tile server: its URL template, the credit it asks for and its deepest zoom. */
export interface CoreMapTiles {
  url: string
  attribution: string
  maxZoom?: number
}

const OSM_TILES: CoreMapTiles = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
}

const props = withDefaults(
  defineProps<{
    points?: CoreMapPoint[]
    routes?: CoreMapRoute[]
    selected?: string | number | null
    height?: number
    bounds?: [[number, number], [number, number]]
    legend?: CoreChartLegendItem[]
    tiles?: CoreMapTiles
    scrollZoom?: boolean
    /** The deepest zoom the view fits to, so one point does not fill the map with a street. */
    maxFitZoom?: number
    /** What the map shows, for screen readers. */
    label?: string
  }>(),
  {
    points: () => [],
    routes: () => [],
    selected: null,
    height: 360,
    bounds: undefined,
    legend: () => [],
    tiles: undefined,
    scrollZoom: false,
    maxFitZoom: 14,
    label: '',
  },
)

const emit = defineEmits<{ 'update:selected': [id: string | number | null] }>()

const root = ref<HTMLElement | null>(null)
const container = ref<HTMLElement | null>(null)
const { palette } = useChartTheme(root)

const DEFAULT_SIZE = 12
const SELECTED_GROWTH = 6
const WORLD_CENTER: [number, number] = [20, 0]

let map: L.Map | null = null
let layer: L.LayerGroup | null = null
let resizeObserver: ResizeObserver | null = null
let resizeTimer: ReturnType<typeof setTimeout> | null = null
/** The view is fitted once the map has a size (it may mount hidden, in a tab). */
let fitPending = true
const markers = new Map<string, L.CircleMarker>()
const lines = new Map<string, L.Polyline>()

const sameId = (a: unknown, b: unknown) => a != null && b != null && String(a) === String(b)

const selectedItem = computed(() => {
  if (props.selected == null) return null
  const point = props.points.find((item) => sameId(item.id, props.selected))
  if (point) return { kind: 'point' as const, item: point }
  const route = props.routes.find((item) => sameId(item.id, props.selected))
  return route ? { kind: 'route' as const, item: route } : null
})

const pointColor = (point: CoreMapPoint) => point.color ?? toneColor(palette.value, point.tone ?? 'primary')

const routeColors = computed(() => seriesColors(palette.value, props.routes))

function pointStyle(point: CoreMapPoint, picked: boolean): L.CircleMarkerOptions {
  const size = point.size ?? DEFAULT_SIZE
  return {
    radius: (picked ? size + SELECTED_GROWTH : size) / 2,
    color: picked ? palette.value.text : palette.value.surface,
    weight: picked ? 3 : 2,
    fillColor: pointColor(point),
    fillOpacity: 1,
  }
}

function routeStyle(route: CoreMapRoute, index: number, picked: boolean): L.PolylineOptions {
  return {
    color: route.color ?? (route.tone ? toneColor(palette.value, route.tone) : routeColors.value[index]),
    weight: picked ? 6 : 4,
    opacity: picked || props.selected == null ? 0.9 : 0.55,
    dashArray: route.dashed ? '8 8' : undefined,
    lineCap: 'round',
    lineJoin: 'round',
  }
}

/** The hover text, built as nodes so a label is never read as HTML. */
function tooltip(label?: string, detail?: string): HTMLElement | null {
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

function pick(id: string | number) {
  emit('update:selected', sameId(id, props.selected) ? null : id)
}

/** Draws the routes and points again, from scratch. */
function draw() {
  if (!map || !layer) return
  layer.clearLayers()
  markers.clear()
  lines.clear()

  props.routes.forEach((route, index) => {
    if (route.path.length < 2) return
    const picked = sameId(route.id, props.selected)
    const line = L.polyline(route.path, routeStyle(route, index, picked))
    const text = tooltip(route.label)
    if (text) line.bindTooltip(text, { sticky: true })
    line.on('click', () => pick(route.id))
    line.addTo(layer!)
    lines.set(String(route.id), line)
  })

  for (const point of props.points) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue
    const picked = sameId(point.id, props.selected)
    const marker = L.circleMarker([point.lat, point.lng], pointStyle(point, picked))
    const text = tooltip(point.label, point.detail)
    if (text) marker.bindTooltip(text, { direction: 'top', offset: [0, -(point.size ?? DEFAULT_SIZE) / 2] })
    marker.on('click', () => pick(point.id))
    marker.addTo(layer!)
    markers.set(String(point.id), marker)
  }

  markers.get(String(props.selected))?.bringToFront()
}

/** Restyles the items whose pick changed, without drawing everything again. */
function restyle() {
  props.points.forEach((point) => {
    const marker = markers.get(String(point.id))
    marker?.setStyle(pointStyle(point, sameId(point.id, props.selected)))
  })
  props.routes.forEach((route, index) => {
    lines.get(String(route.id))?.setStyle(routeStyle(route, index, sameId(route.id, props.selected)))
  })
  markers.get(String(props.selected))?.bringToFront()
}

/** Every place drawn: the points and the routes' paths. */
function drawnPlaces(): [number, number][] {
  return [
    ...props.points
      .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng))
      .map((point) => [point.lat, point.lng] as [number, number]),
    ...props.routes.flatMap((route) => route.path),
  ]
}

/** Fits the view to what is drawn, or to `bounds` (the whole world) with nothing drawn. */
function fit() {
  if (!map) return
  const { x, y } = map.getSize()
  if (!x || !y) {
    fitPending = true
    return
  }
  fitPending = false
  const places = drawnPlaces()
  if (places.length === 1) {
    map.setView(places[0], props.maxFitZoom)
  } else if (places.length > 1) {
    map.fitBounds(L.latLngBounds(places), { padding: [28, 28], maxZoom: props.maxFitZoom })
  } else if (props.bounds) {
    map.fitBounds(L.latLngBounds(props.bounds), { padding: [8, 8] })
  } else {
    map.setView(WORLD_CENTER, 2)
  }
}

/** Centres the map on a point or a route. */
function focus(id: string | number) {
  if (!map) return
  const point = props.points.find((item) => sameId(item.id, id))
  if (point) {
    map.setView([point.lat, point.lng], Math.max(map.getZoom(), Math.min(props.maxFitZoom, 12)))
    return
  }
  const route = props.routes.find((item) => sameId(item.id, id))
  if (route?.path.length) {
    map.fitBounds(L.latLngBounds(route.path), { padding: [28, 28], maxZoom: props.maxFitZoom })
  }
}

defineExpose({ focus, fit })

onMounted(() => {
  if (!container.value) return
  map = L.map(container.value, {
    center: WORLD_CENTER,
    zoom: 2,
    scrollWheelZoom: props.scrollZoom,
    attributionControl: true,
  })
  const tiles = props.tiles ?? OSM_TILES
  L.tileLayer(tiles.url, {
    attribution: tiles.attribution,
    maxZoom: tiles.maxZoom ?? 19,
  }).addTo(map)
  layer = L.layerGroup().addTo(map)
  draw()
  fit()

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        map?.invalidateSize({ animate: false, pan: false })
        if (fitPending) fit()
      }, 80)
    })
    resizeObserver.observe(container.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  if (resizeTimer) clearTimeout(resizeTimer)
  map?.remove()
  map = null
  layer = null
})

watch(
  () => [props.points, props.routes],
  () => {
    draw()
    fit()
  },
  { deep: true },
)

watch(() => props.selected, restyle)

watch(palette, draw)
</script>

<style scoped>
.core-map {
  position: relative;
  min-width: 0;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
  font-family: var(--font-sans);
}

.core-map__canvas {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--color-surface-muted);
}

.core-map__detail {
  position: absolute;
  top: calc(var(--spacing) * 3);
  right: calc(var(--spacing) * 3);
  z-index: 1000;
  width: min(280px, calc(100% - var(--spacing) * 6));
  max-height: calc(100% - var(--spacing) * 6);
  overflow-y: auto;
  padding: calc(var(--spacing) * 3) calc(var(--spacing) * 4);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-md);
  font-size: var(--text-md);
  color: var(--color-text);
}

.core-map__close {
  float: right;
  margin: calc(var(--spacing) * -1) calc(var(--spacing) * -2) 0 calc(var(--spacing) * 2);
}

.core-map__legend {
  position: absolute;
  bottom: calc(var(--spacing) * 3);
  left: calc(var(--spacing) * 3);
  z-index: 1000;
  max-width: calc(100% - var(--spacing) * 6);
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 3);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-surface) 92%, transparent);
  box-shadow: var(--shadow-sm);
}

.core-map :deep(.leaflet-container) {
  font-family: var(--font-sans);
}

/* A clicked point or route shows as picked; the browser's focus box would hide its ring. */
.core-map :deep(.leaflet-interactive:focus) {
  outline: none;
}

.core-map :deep(.leaflet-control-attribution) {
  font-size: 10px;
}

.core-map :deep(.leaflet-tooltip) {
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2.5);
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--color-inverse);
  box-shadow: var(--shadow-md);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-on-inverse);
}

.core-map :deep(.leaflet-tooltip-top::before) {
  border-top-color: var(--color-inverse);
}

.core-map :deep(.core-map__tooltip) {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.core-map :deep(.core-map__tooltip strong) {
  font-weight: var(--font-weight-medium);
}
</style>

<style>
/* Dark mode: the light tiles, turned dark without changing the hues of land and water. */
body[data-theme='dark'] .core-map .leaflet-tile-pane {
  filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.85);
}
</style>
