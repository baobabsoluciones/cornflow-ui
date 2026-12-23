<!--
  CoreMap: a map made of layers, drawn with Leaflet in the app's colours.

  The simple map takes `points` and `routes` (as CoreMapPoints and CoreMapRoutes take them):
    <CoreMap v-model:selected="store" :points="stores" :routes="routes" />

  A richer one puts layers inside, drawn from the bottom up as areas, heat, routes and points:
    <CoreMap v-model:selected="picked" :base-maps="[CORE_MAP_TILES.light, CORE_MAP_TILES.satellite]"
      :controls="['layers', 'fullscreen', 'area']" @select-area="filterBy">
      <CoreMapAreas label="Zones" :geojson="zones" :values="demand" scale-label="Demand" />
      <CoreMapHeat label="Orders" :points="orders" />
      <CoreMapRoutes label="Trips" :routes="trips" arrows />
      <CoreMapPoints label="Clients" :points="clients" cluster />
    </CoreMap>

  - `v-model:selected`: the item picked in any layer; a click picks it, a second click or Escape
    lets it go. It is the item's id, or `{ layer, id }` when its layer has a `name`: give layers
    whose ids can repeat (client 1 and depot 1) a `name`, so picking one does not pick the other.
    A bare id is looked for in every layer. The `detail` slot opens over the map for it, with
    `{ point, route, area, item, kind, close }`.
  - The view fits what the layers draw whenever their data changes; with nothing drawn, it shows
    `bounds` (`[[south, west], [north, east]]`), or the whole world.
  - The tools on the left zoom and show everything. `controls` adds `layers` (base maps and the
    layers that have a `label`, to show or hide), `fullscreen` and `area` (drag a rectangle:
    `select-area` gives its bounds and the ids of the points and areas inside, with `items` telling
    the layer `name` of each, or `null` when cleared).
  - `base-maps`: tile servers to choose from (`CORE_MAP_TILES` has some ready); `tiles`, the one
    server when there is no choice. OpenStreetMap by default. In dark mode light tiles are
    darkened.
  - The legend in the corner holds `legend` (entries as CoreChartLegend takes them), the colour
    scales of the layers and the `legend` slot.
  - `scroll-zoom`: the mouse wheel zooms; off by default, so the wheel scrolls the page.
  - Exposed: `focus(selection)` centres the map on an item (an id or `{ layer, id }`), `fit()` shows everything, `getMap()` gives
    the Leaflet map. `ready` gives it too, once it exists. A layer of the application's own takes
    it with `useCoreMap()`.
-->
<template>
  <div
    ref="root"
    class="core-map"
    :class="{ 'has-dark-tiles': activeTiles.dark, 'is-picking-area': picking }"
    :style="{ height: `${height}px` }"
    @keydown.esc="onEscape"
  >
    <div
      ref="container"
      class="core-map__canvas"
      role="region"
      :aria-label="label || undefined"
    />

    <CoreMapRoutes
      v-if="routes.length"
      :routes="routes"
    />
    <CoreMapPoints
      v-if="points.length"
      :points="points"
    />
    <slot />

    <div
      class="core-map__tools"
      role="toolbar"
      :aria-label="t('dashboard.map.tools')"
      aria-orientation="vertical"
    >
      <div class="core-map__tool-group">
        <button
          type="button"
          class="core-map__tool"
          :title="t('dashboard.map.zoomIn')"
          :aria-label="t('dashboard.map.zoomIn')"
          @click="leaflet?.zoomIn()"
        >
          <CoreIcon
            name="mdi-plus"
            :size="18"
          />
        </button>
        <button
          type="button"
          class="core-map__tool"
          :title="t('dashboard.map.zoomOut')"
          :aria-label="t('dashboard.map.zoomOut')"
          @click="leaflet?.zoomOut()"
        >
          <CoreIcon
            name="mdi-minus"
            :size="18"
          />
        </button>
      </div>
      <div class="core-map__tool-group">
        <button
          type="button"
          class="core-map__tool"
          :title="t('dashboard.map.fit')"
          :aria-label="t('dashboard.map.fit')"
          @click="fit()"
        >
          <CoreIcon
            name="mdi-fit-to-screen-outline"
            :size="17"
          />
        </button>
        <button
          v-if="controls.includes('fullscreen')"
          type="button"
          class="core-map__tool"
          data-tool="fullscreen"
          :title="t(fullscreen ? 'dashboard.map.exitFullscreen' : 'dashboard.map.fullscreen')"
          :aria-label="t(fullscreen ? 'dashboard.map.exitFullscreen' : 'dashboard.map.fullscreen')"
          :aria-pressed="fullscreen"
          @click="toggleFullscreen"
        >
          <CoreIcon
            :name="fullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
            :size="19"
          />
        </button>
        <button
          v-if="controls.includes('area')"
          type="button"
          class="core-map__tool"
          data-tool="area"
          :class="{ 'is-active': picking || hasArea }"
          :title="t(hasArea ? 'dashboard.map.clearArea' : 'dashboard.map.selectArea')"
          :aria-label="t(hasArea ? 'dashboard.map.clearArea' : 'dashboard.map.selectArea')"
          :aria-pressed="picking || hasArea"
          @click="toggleArea"
        >
          <CoreIcon
            :name="hasArea ? 'mdi-selection-remove' : 'mdi-selection-drag'"
            :size="17"
          />
        </button>
        <CorePopover
          v-if="controls.includes('layers')"
          side="right"
          align="start"
          :width="240"
        >
          <template #trigger>
            <button
              type="button"
              class="core-map__tool"
              data-tool="layers"
              :title="t('dashboard.map.layers')"
              :aria-label="t('dashboard.map.layers')"
            >
              <CoreIcon
                name="mdi-layers-outline"
                :size="18"
              />
            </button>
          </template>
          <div class="core-map__layers">
            <template v-if="baseTiles.length > 1">
              <p class="core-map__layers-title">
                {{ t('dashboard.map.baseMap') }}
              </p>
              <div
                class="core-map__bases"
                role="radiogroup"
                :aria-label="t('dashboard.map.baseMap')"
              >
                <button
                  v-for="(tiles, index) in baseTiles"
                  :key="tiles.url"
                  type="button"
                  role="radio"
                  class="core-map__base"
                  :class="{ 'is-active': index === baseIndex }"
                  :aria-checked="index === baseIndex"
                  @click="baseIndex = index"
                >
                  {{ tiles.label ?? `${index + 1}` }}
                </button>
              </div>
            </template>
            <template v-if="namedLayers.length">
              <p class="core-map__layers-title">
                {{ t('dashboard.map.overlays') }}
              </p>
              <CoreCheckbox
                v-for="layer in namedLayers"
                :key="layer.id"
                class="core-map__layer"
                :model-value="isVisible(layer.id)"
                @update:model-value="setVisible(layer.id, $event)"
              >
                <span
                  class="core-map__swatch"
                  :style="{ background: layer.color }"
                  aria-hidden="true"
                />
                {{ layer.label }}
              </CoreCheckbox>
            </template>
          </div>
        </CorePopover>
      </div>
    </div>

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
        :aria-label="t('common.close')"
        @click="emit('update:selected', null)"
      />
      <slot
        name="detail"
        :point="selectedItem.kind === 'point' ? (selectedItem.item as CoreMapPoint) : null"
        :route="selectedItem.kind === 'route' ? (selectedItem.item as CoreMapRoute) : null"
        :area="selectedItem.kind === 'area' ? (selectedItem.item as CoreMapArea) : null"
        :item="selectedItem.item"
        :kind="selectedItem.kind"
        :close="() => emit('update:selected', null)"
      />
    </aside>

    <div
      v-if="legend.length || scales.length || $slots.legend"
      class="core-map__legend"
    >
      <CoreChartLegend
        v-if="legend.length"
        :items="legend"
      />
      <div
        v-for="(scale, index) in scales"
        :key="index"
        class="core-map__scale"
      >
        <span
          v-if="scale.label"
          class="core-map__scale-label"
        >{{ scale.label }}</span>
        <span
          class="core-map__scale-bar"
          :style="{ background: scale.gradient }"
          aria-hidden="true"
        />
        <span class="core-map__scale-ends">
          <span>{{ scale.min }}</span>
          <span>{{ scale.max }}</span>
        </span>
      </div>
      <slot name="legend" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreCheckbox from '@cornflow-ui/core/components/core/CoreCheckbox.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CorePopover from '@cornflow-ui/core/components/core/CorePopover.vue'
import CoreChartLegend, {
  type CoreChartLegendItem,
} from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'
import type { CoreMapArea } from '@cornflow-ui/core/components/core/dashboard/CoreMapAreas.vue'
import CoreMapPoints, { type CoreMapPoint } from '@cornflow-ui/core/components/core/dashboard/CoreMapPoints.vue'
import CoreMapRoutes, { type CoreMapRoute } from '@cornflow-ui/core/components/core/dashboard/CoreMapRoutes.vue'
import {
  CORE_MAP_TILES,
  MAP_CONTEXT,
  MAP_PANES,
  flattenPlaces,
  sameSelection,
  selectedIn,
  type CoreMapContext,
  type CoreMapId,
  type CoreMapLatLng,
  type CoreMapLayerHandle,
  type CoreMapLayerView,
  type CoreMapPicked,
  type CoreMapScaleView,
  type CoreMapSelection,
  type CoreMapTiles,
} from '@cornflow-ui/core/components/core/dashboard/mapModel'
import { useChartTheme } from '@cornflow-ui/core/composables/useChartTheme'
import { i18n } from '@cornflow-ui/core/plugins/i18n'

defineOptions({ name: 'CoreMap' })

export type { CoreMapPoint, CoreMapRoute, CoreMapTiles }

export type CoreMapControl = 'layers' | 'fullscreen' | 'area'

/** A stretch picked on the map, and what falls inside it. */
export interface CoreMapAreaSelection {
  bounds: [CoreMapLatLng, CoreMapLatLng]
  /** The ids of the points and areas inside, from every layer shown. */
  ids: CoreMapId[]
  /** The same, each with the `name` of its layer (`null` for a layer without one). */
  items: { layer: string | null; id: CoreMapId }[]
}

const props = withDefaults(
  defineProps<{
    points?: CoreMapPoint[]
    routes?: CoreMapRoute[]
    selected?: CoreMapSelection | null
    height?: number
    bounds?: [CoreMapLatLng, CoreMapLatLng]
    legend?: CoreChartLegendItem[]
    tiles?: CoreMapTiles
    baseMaps?: CoreMapTiles[]
    controls?: CoreMapControl[]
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
    baseMaps: () => [],
    controls: () => [],
    scrollZoom: false,
    maxFitZoom: 14,
    label: '',
  },
)

const emit = defineEmits<{
  'update:selected': [selection: CoreMapSelection | null]
  'select-area': [selection: CoreMapAreaSelection | null]
  ready: [map: L.Map]
}>()

const t = (key: string) => i18n.global.t(key)

const root = ref<HTMLElement | null>(null)
const container = ref<HTMLElement | null>(null)
const { palette } = useChartTheme(root)

const WORLD_CENTER: CoreMapLatLng = [20, 0]

/* The layers */

const leaflet = shallowRef<L.Map | null>(null)
const layers = shallowRef<CoreMapLayerHandle[]>([])
const hidden = ref(new Set<string>())
/** What each layer published, with the text it was compared by, so only a change draws again. */
const views = shallowRef(new Map<string, { view: CoreMapLayerView; key: string }>())
const picks = shallowRef(new Map<string, { picked: CoreMapPicked | null; key: string }>())

/** A copy of a map with one entry set, or left out when `value` is undefined. */
function withEntry<T>(store: Map<string, T>, id: string, value: T | undefined): Map<string, T> {
  const next = new Map(store)
  if (value === undefined) next.delete(id)
  else next.set(id, value)
  return next
}

function publish(id: string, view: CoreMapLayerView) {
  const key = JSON.stringify(view)
  if (views.value.get(id)?.key !== key) views.value = withEntry(views.value, id, { view, key })
}

function publishPicked(id: string, picked: CoreMapPicked | null) {
  const key = JSON.stringify(picked)
  if (picks.value.get(id)?.key !== key) picks.value = withEntry(picks.value, id, { picked, key })
}

let fitQueued = false

const context: CoreMapContext = {
  map: leaflet,
  palette,
  selected: computed(() => props.selected),
  pick: (selection) => emit('update:selected', sameSelection(selection, props.selected) ? null : selection),
  register: (handle) => {
    layers.value = [...layers.value, handle]
    return () => {
      layers.value = layers.value.filter((layer) => layer !== handle)
      views.value = withEntry(views.value, handle.id, undefined)
      picks.value = withEntry(picks.value, handle.id, undefined)
    }
  },
  publish,
  publishPicked,
  isVisible: (id) => !hidden.value.has(id),
  setVisible: (id, visible) => {
    if (visible === !hidden.value.has(id)) return
    const next = new Set(hidden.value)
    if (visible) next.delete(id)
    else next.add(id)
    hidden.value = next
  },
  changed: () => {
    if (fitQueued) return
    fitQueued = true
    nextTick(() => {
      fitQueued = false
      fit()
    })
  },
}

provide(MAP_CONTEXT, context)

const { isVisible, setVisible } = context

const namedLayers = computed(() =>
  layers.value.flatMap((layer) => {
    const view = views.value.get(layer.id)?.view
    return view?.label ? [{ id: layer.id, label: view.label, color: view.color }] : []
  }),
)

const shownLayers = computed(() => layers.value.filter((layer) => isVisible(layer.id)))

const scales = computed(() =>
  shownLayers.value
    .map((layer) => views.value.get(layer.id)?.view.scale ?? null)
    .filter((scale): scale is CoreMapScaleView => scale !== null),
)

const selectedItem = computed(() => {
  if (props.selected == null) return null
  for (const layer of layers.value) {
    const picked = picks.value.get(layer.id)?.picked
    if (picked) return picked
  }
  return null
})

/* The map */

let map: L.Map | null = null
let tileLayer: L.TileLayer | null = null
let resizeObserver: ResizeObserver | null = null
let resizeTimer: ReturnType<typeof setTimeout> | null = null
/** The view is fitted once the map has a size (it may mount hidden, in a tab). */
let fitPending = true

const baseTiles = computed<CoreMapTiles[]>(() =>
  props.baseMaps.length ? props.baseMaps : [props.tiles ?? CORE_MAP_TILES.streets],
)
const baseIndex = ref(0)
const activeTiles = computed(() => baseTiles.value[Math.min(baseIndex.value, baseTiles.value.length - 1)])

function showTiles() {
  if (!map) return
  tileLayer?.remove()
  const tiles = activeTiles.value
  tileLayer = L.tileLayer(tiles.url, {
    attribution: tiles.attribution,
    maxZoom: tiles.maxZoom ?? 19,
    ...(tiles.subdomains ? { subdomains: tiles.subdomains } : {}),
  }).addTo(map)
}

/** Every place the shown layers draw. */
const drawnPlaces = () => shownLayers.value.flatMap((layer) => layer.places())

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

/** Centres the map on an item of any layer. */
function focus(selection: CoreMapSelection) {
  if (!map) return
  const found = layers.value
    .map((layer) => {
      const id = selectedIn(selection, layer.name?.())
      return id == null ? null : layer.find?.(id)
    })
    .find(Boolean)
  if (!found) return
  const item = found.item as { lat?: number; lng?: number; path?: unknown; polygon?: unknown; center?: CoreMapLatLng }
  if (typeof item.lat === 'number' && typeof item.lng === 'number') {
    map.setView([item.lat, item.lng], Math.max(map.getZoom(), Math.min(props.maxFitZoom, 12)))
    return
  }
  const places = item.center ? [item.center] : flattenPlaces(item.path ?? item.polygon)
  if (places.length) map.fitBounds(L.latLngBounds(places), { padding: [28, 28], maxZoom: props.maxFitZoom })
}

defineExpose({ focus, fit, getMap: () => map })

/* Fullscreen */

const fullscreen = ref(false)

function toggleFullscreen() {
  if (document.fullscreenElement === root.value) document.exitFullscreen?.()
  else root.value?.requestFullscreen?.()
}

function onFullscreenChange() {
  fullscreen.value = document.fullscreenElement === root.value
  nextTick(() => map?.invalidateSize({ animate: false }))
}

/* Picking an area */

const picking = ref(false)
const hasArea = ref(false)
let areaStart: L.LatLng | null = null
let areaShape: L.Rectangle | null = null

function setPicking(value: boolean) {
  picking.value = value
  if (!map) return
  if (value) map.dragging.disable()
  else map.dragging.enable()
}

function clearArea() {
  areaShape?.remove()
  areaShape = null
  if (hasArea.value) emit('select-area', null)
  hasArea.value = false
}

function toggleArea() {
  if (hasArea.value) clearArea()
  else setPicking(!picking.value)
}

function onAreaStart(event: L.LeafletMouseEvent) {
  if (!picking.value || !map) return
  areaStart = event.latlng
  areaShape?.remove()
  areaShape = L.rectangle(L.latLngBounds(areaStart, areaStart), {
    color: palette.value.primary,
    weight: 2,
    dashArray: '6 4',
    fillColor: palette.value.primary,
    fillOpacity: 0.08,
    interactive: false,
  }).addTo(map)
}

function onAreaMove(event: L.LeafletMouseEvent) {
  if (picking.value && areaStart) areaShape?.setBounds(L.latLngBounds(areaStart, event.latlng))
}

function onAreaEnd(event: L.LeafletMouseEvent) {
  if (!picking.value || !areaStart) return
  const bounds = L.latLngBounds(areaStart, event.latlng)
  areaStart = null
  setPicking(false)
  hasArea.value = true
  emit('select-area', {
    bounds: [
      [bounds.getSouth(), bounds.getWest()],
      [bounds.getNorth(), bounds.getEast()],
    ],
    ...insideArea(bounds),
  })
}

/** The points and areas of the layers shown inside an area picked on the map. */
function insideArea(bounds: L.LatLngBounds): Pick<CoreMapAreaSelection, 'ids' | 'items'> {
  const items = shownLayers.value.flatMap((layer) => {
    const name = layer.name?.() ?? null
    return (layer.within?.(bounds) ?? []).map((id) => ({ layer: name, id }))
  })
  return { ids: items.map((item) => item.id), items }
}

function onEscape() {
  if (picking.value) {
    areaShape?.remove()
    areaStart = null
    setPicking(false)
  } else if (props.selected != null) {
    emit('update:selected', null)
  } else if (hasArea.value) {
    clearArea()
  }
}

/* Lifecycle */

onMounted(() => {
  if (!container.value) return
  map = L.map(container.value, {
    center: WORLD_CENTER,
    zoom: 2,
    scrollWheelZoom: props.scrollZoom,
    zoomControl: false,
    zoomSnap: 0.5,
    attributionControl: true,
  })
  for (const pane of Object.values(MAP_PANES)) {
    const element = map.createPane(pane.name)
    element.style.zIndex = String(pane.zIndex)
  }
  showTiles()
  map.on('mousedown', onAreaStart)
  map.on('mousemove', onAreaMove)
  map.on('mouseup', onAreaEnd)
  leaflet.value = map
  fit()
  emit('ready', map)

  document.addEventListener('fullscreenchange', onFullscreenChange)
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
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  resizeObserver?.disconnect()
  if (resizeTimer) clearTimeout(resizeTimer)
  leaflet.value = null
  map?.remove()
  map = null
})

watch(activeTiles, showTiles)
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

.core-map:fullscreen {
  height: 100vh !important;
  border-radius: 0;
}

.core-map__canvas {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--color-surface-muted);
}

.core-map.is-picking-area .core-map__canvas {
  cursor: crosshair;
}

.core-map__tools {
  position: absolute;
  top: calc(var(--spacing) * 3);
  left: calc(var(--spacing) * 3);
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
}

.core-map__tool-group {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.core-map__tool {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-text);
  cursor: pointer;
}

.core-map__tool + .core-map__tool {
  border-top: 1px solid var(--color-border);
}

.core-map__tool:hover {
  background: var(--color-surface-hover);
}

.core-map__tool:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.core-map__tool.is-active {
  background: var(--color-primary-subtle);
  color: var(--color-primary);
}

.core-map__layers {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  padding: calc(var(--spacing) * 1);
}

.core-map__layers-title {
  margin: 0;
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-subtle);
  text-transform: uppercase;
}

.core-map__layers-title:not(:first-child) {
  margin-top: calc(var(--spacing) * 2);
}

.core-map__bases {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: calc(var(--spacing) * 1.5);
}

.core-map__base {
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font: inherit;
  font-size: var(--text-sm);
  color: var(--color-text);
  cursor: pointer;
}

.core-map__base:hover {
  background: var(--color-surface-hover);
}

.core-map__base:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.core-map__base.is-active {
  border-color: var(--color-primary);
  background: var(--color-primary-subtle);
  color: var(--color-primary);
  font-weight: var(--font-weight-medium);
}

.core-map__layer {
  font-size: var(--text-sm);
}

.core-map__swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: calc(var(--spacing) * 1.5);
  border-radius: var(--radius-full);
  vertical-align: baseline;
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
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  max-width: calc(100% - var(--spacing) * 6);
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-surface) 92%, transparent);
  box-shadow: var(--shadow-sm);
}

.core-map__scale {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 150px;
}

.core-map__scale-label {
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.core-map__scale-bar {
  height: 8px;
  border-radius: var(--radius-full);
}

.core-map__scale-ends {
  display: flex;
  justify-content: space-between;
  gap: calc(var(--spacing) * 3);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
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

.core-map :deep(.leaflet-tooltip.core-map__label) {
  padding: 1px calc(var(--spacing) * 1.5);
  background: color-mix(in srgb, var(--color-surface) 90%, transparent);
  box-shadow: none;
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.core-map :deep(.leaflet-tooltip.core-map__label::before) {
  display: none;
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
/* Dark mode: light tiles, turned dark without changing the hues of land and water. */
body[data-theme='dark'] .core-map:not(.has-dark-tiles) .leaflet-tile-pane {
  filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.85);
}
</style>
