<!--
  CoreMapPoints: a layer of places, inside a CoreMap.

  - `points`: `{ id, lat, lng, label?, detail?, tone?, color?, size?, icon? }`. A point with an
    `icon` (`mdi-…`) is a pin with the icon in it; the rest are circles, light enough for
    thousands.
  - `cluster`: points close on screen gather in a bubble with how many they are, until
    `cluster-until` zoom; a click on the bubble zooms into it. The picked point never hides in one.
  - `labels`: the label of each point stays written beside it, not only on hover.
  - `label` names the layer in the layer switch; `visible` shows or hides it.
  - A click picks a point (the `v-model:selected` of the map). With a `name`, the selection is
    `{ layer: name, id }`, so a point does not share it with an item of another layer that has the
    same id (client 1 and depot 1).

  <CoreMap :controls="['layers']">
    <CoreMapPoints label="Clients" :points="clients" cluster />
    <CoreMapPoints label="Depots" :points="depots" labels />
  </CoreMap>
-->
<template>
  <!-- Drawn by Leaflet, in the map. -->
</template>

<script setup lang="ts">
import { watch } from 'vue'
import L from 'leaflet'
import { toneColor } from '@cornflow-ui/core/components/core/dashboard/chartModel'
import {
  MAP_PANES,
  clusterItems,
  mapTooltip,
  safeIcon,
  sameId,
  useCoreMap,
  useMapLayer,
  validPlace,
  type CoreMapId,
} from '@cornflow-ui/core/components/core/dashboard/mapModel'
import { i18n } from '@cornflow-ui/core/plugins/i18n'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreMapPoints' })

/** A place on the map. */
export interface CoreMapPoint {
  id: CoreMapId
  lat: number
  lng: number
  label?: string
  detail?: string
  tone?: CoreTone
  color?: string
  /** Diameter in px: 12 for a circle, 28 for a pin, by default. */
  size?: number
  /** An icon (`mdi-truck`) makes the point a pin with the icon in it. */
  icon?: string
}

const props = withDefaults(
  defineProps<{
    points?: CoreMapPoint[]
    cluster?: boolean
    clusterRadius?: number
    clusterUntil?: number
    labels?: boolean
    label?: string
    name?: string
    visible?: boolean
  }>(),
  {
    points: () => [],
    cluster: false,
    clusterRadius: 64,
    clusterUntil: 15,
    labels: false,
    label: undefined,
    name: undefined,
    visible: true,
  },
)

const CIRCLE_SIZE = 12
const PIN_SIZE = 28
const SELECTED_GROWTH = 6

const placed = () => props.points.filter((point) => validPlace(point.lat, point.lng))

/** The map, taken before the layer joins it: the view of the layer reads its palette. */
const context = useCoreMap()

const pointColor = (point: CoreMapPoint) => point.color ?? toneColor(context.palette.value, point.tone ?? 'primary')

const { group, selected, pick } = useMapLayer(
  'points',
  {
    name: () => props.name,
    view: () => ({ label: props.label, color: props.points[0] ? pointColor(props.points[0]) : undefined }),
    places: () => placed().map((point) => [point.lat, point.lng]),
    find: (id) => {
      const point = props.points.find((item) => sameId(item.id, id))
      return point ? { kind: 'point', item: point } : null
    },
    within: (bounds) => placed().filter((point) => bounds.contains([point.lat, point.lng])).map((point) => point.id),
  },
  () => props.visible,
)

function circle(point: CoreMapPoint, picked: boolean) {
  const size = point.size ?? CIRCLE_SIZE
  const palette = context.palette.value
  return L.circleMarker([point.lat, point.lng], {
    pane: MAP_PANES.points.name,
    radius: (picked ? size + SELECTED_GROWTH : size) / 2,
    color: picked ? palette.text : palette.surface,
    weight: picked ? 3 : 2,
    fillColor: pointColor(point),
    fillOpacity: 1,
  })
}

function pin(point: CoreMapPoint, picked: boolean) {
  const size = (point.size ?? PIN_SIZE) + (picked ? SELECTED_GROWTH : 0)
  const element = document.createElement('span')
  element.className = `core-map-pin${picked ? ' is-selected' : ''}`
  element.style.setProperty('--pin', pointColor(point))
  element.style.width = `${size}px`
  element.style.height = `${size}px`
  const icon = document.createElement('i')
  icon.className = `mdi ${safeIcon(point.icon)}`
  icon.style.fontSize = `${Math.round(size * 0.55)}px`
  element.append(icon)
  return L.marker([point.lat, point.lng], {
    pane: MAP_PANES.points.name,
    icon: L.divIcon({ html: element, className: 'core-map-pin-host', iconSize: [size, size] }),
    title: point.label,
    alt: point.label,
    keyboard: true,
    zIndexOffset: picked ? 1000 : 0,
  })
}

function drawPoint(point: CoreMapPoint) {
  const picked = sameId(point.id, selected.value)
  const marker = safeIcon(point.icon) ? pin(point, picked) : circle(point, picked)
  const half = (point.size ?? (point.icon ? PIN_SIZE : CIRCLE_SIZE)) / 2
  if (props.labels && point.label) {
    marker.bindTooltip(mapTooltip(point.label)!, {
      permanent: true,
      direction: 'right',
      offset: [half + 2, 0],
      className: 'core-map__label',
    })
  } else {
    const text = mapTooltip(point.label, point.detail)
    if (text) marker.bindTooltip(text, { direction: 'top', offset: [0, -half] })
  }
  marker.on('click', () => pick(point.id))
  marker.addTo(group)
  if (picked && marker instanceof L.CircleMarker) marker.bringToFront()
}

function drawCluster(points: CoreMapPoint[], lat: number, lng: number, map: L.Map) {
  const colors = new Set(points.map(pointColor))
  const size = Math.round(24 + Math.min(18, Math.log2(points.length) * 3.5))
  const element = document.createElement('span')
  element.className = 'core-map-cluster'
  element.style.setProperty('--cluster', colors.size === 1 ? [...colors][0] : toneColor(context.palette.value, 'primary'))
  element.style.width = `${size}px`
  element.style.height = `${size}px`
  element.textContent = String(points.length)
  const text = i18n.global.t('dashboard.map.cluster', { count: points.length })
  const marker = L.marker([lat, lng], {
    pane: MAP_PANES.points.name,
    icon: L.divIcon({ html: element, className: 'core-map-pin-host', iconSize: [size, size] }),
    title: text,
    alt: text,
    keyboard: true,
  })
  marker.on('click', () => {
    map.fitBounds(L.latLngBounds(points.map((point) => [point.lat, point.lng] as [number, number])), {
      padding: [48, 48],
      maxZoom: props.clusterUntil,
    })
  })
  marker.addTo(group)
}

function draw() {
  group.clearLayers()
  const map = context.map.value
  const points = placed()
  if (!props.cluster || !map || map.getZoom() >= props.clusterUntil) {
    points.forEach(drawPoint)
    return
  }
  const zoom = map.getZoom()
  const free = points.filter((point) => sameId(point.id, selected.value))
  const rest = points.filter((point) => !sameId(point.id, selected.value))
  for (const cluster of clusterItems(rest, (point) => map.project([point.lat, point.lng], zoom), props.clusterRadius)) {
    if (cluster.items.length === 1) drawPoint(cluster.items[0])
    else drawCluster(cluster.items, cluster.lat, cluster.lng, map)
  }
  free.forEach(drawPoint)
}

watch(
  () => props.points,
  () => {
    draw()
    context.changed()
  },
  { deep: true },
)

watch([() => props.cluster, () => props.labels, selected, context.palette], draw)

watch(
  context.map,
  (map, _, onCleanup) => {
    draw()
    if (!map) return
    const regroup = () => props.cluster && draw()
    map.on('zoomend', regroup)
    onCleanup(() => map.off('zoomend', regroup))
  },
  { immediate: true },
)
</script>

<style>
.core-map-pin-host {
  background: none;
  border: 0;
}

.core-map-pin {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border: 2px solid var(--color-surface);
  border-radius: var(--radius-full);
  background: var(--pin);
  box-shadow: var(--shadow-sm);
  color: #fff;
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard);
}

.core-map-pin:hover {
  transform: scale(1.08);
}

.core-map-pin.is-selected {
  border: 3px solid var(--color-text);
}

.core-map-cluster {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--cluster) 88%, transparent);
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--cluster) 25%, transparent);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  font-weight: var(--font-weight-bold);
  font-variant-numeric: tabular-nums;
  color: #fff;
  cursor: pointer;
}

.core-map-cluster:hover {
  box-shadow: 0 0 0 8px color-mix(in srgb, var(--cluster) 30%, transparent);
}
</style>
