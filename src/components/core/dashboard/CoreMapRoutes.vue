<!--
  CoreMapRoutes: a layer of routes, inside a CoreMap.

  - `routes`: `{ id, path: [lat, lng][], label?, detail?, tone?, color?, dashed?, progress?, icon? }`.
    Without a colour, each route takes the next colour of the charts.
  - `progress` (0–1): the part travelled is drawn solid and the rest faint, with the vehicle (a pin
    with `icon`, a truck by default) where it is now.
  - `arrows`: chevrons along each route show which way it goes.
  - `animated`: dashes flow along the routes, the way they go (still when the user asks for less
    motion).
  - `label` names the layer in the layer switch; `visible` shows or hides it.
  - A click picks a route (the `v-model:selected` of the map); with a `name`, the selection is
    `{ layer: name, id }` (see CoreMapPoints).

  <CoreMap>
    <CoreMapRoutes label="Trips" :routes="trips" arrows />
  </CoreMap>
-->
<template>
  <!-- Drawn by Leaflet, in the map. -->
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import L from 'leaflet'
import { seriesColors, toneColor } from '@cornflow-ui/core/components/core/dashboard/chartModel'
import {
  MAP_PANES,
  alongPath,
  mapTooltip,
  safeIcon,
  sameId,
  useCoreMap,
  useMapLayer,
  type CoreMapId,
  type CoreMapLatLng,
} from '@cornflow-ui/core/components/core/dashboard/mapModel'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreMapRoutes' })

/** A line through places on the map. */
export interface CoreMapRoute {
  id: CoreMapId
  path: CoreMapLatLng[]
  label?: string
  detail?: string
  tone?: CoreTone
  color?: string
  dashed?: boolean
  /** 0–1: how much of the route is travelled. */
  progress?: number
  /** The icon of the vehicle shown where the route has got to (`mdi-truck` by default). */
  icon?: string
}

const props = withDefaults(
  defineProps<{
    routes?: CoreMapRoute[]
    arrows?: boolean
    animated?: boolean
    label?: string
    name?: string
    visible?: boolean
  }>(),
  { routes: () => [], arrows: false, animated: false, label: undefined, name: undefined, visible: true },
)

const ARROW_GAP = 110
const VEHICLE_SIZE = 26

const drawable = () => props.routes.filter((route) => route.path.length >= 2)

/** The map, taken before the layer joins it: the view of the layer reads its palette. */
const context = useCoreMap()

const autoColors = computed(() => seriesColors(context.palette.value, props.routes))

const colors = computed(() =>
  props.routes.map(
    (route, index) =>
      route.color ?? (route.tone ? toneColor(context.palette.value, route.tone) : autoColors.value[index]),
  ),
)

const { group, selected, pick } = useMapLayer(
  'routes',
  {
    name: () => props.name,
    view: () => ({ label: props.label, color: props.routes[0] ? colors.value[0] : undefined }),
    places: () => drawable().flatMap((route) => route.path),
    find: (id) => {
      const route = props.routes.find((item) => sameId(item.id, id))
      return route ? { kind: 'route', item: route } : null
    },
  },
  () => props.visible,
)

function line(route: CoreMapRoute, path: CoreMapLatLng[], color: string, picked: boolean, faint = false) {
  const anySelected = selected.value != null
  const flowing = props.animated && !faint
  return L.polyline(path, {
    pane: MAP_PANES.routes.name,
    color,
    weight: picked ? 6 : 4,
    opacity: faint ? 0.35 : picked || !anySelected ? 0.9 : 0.55,
    dashArray: flowing ? '10 12' : faint ? '2 8' : route.dashed ? '8 8' : undefined,
    className: flowing ? 'core-map-route--flow' : undefined,
    lineCap: 'round',
    lineJoin: 'round',
  })
}

function vehicle(route: CoreMapRoute, at: CoreMapLatLng, color: string) {
  const element = document.createElement('span')
  element.className = 'core-map-pin core-map-vehicle'
  element.style.setProperty('--pin', color)
  element.style.width = `${VEHICLE_SIZE}px`
  element.style.height = `${VEHICLE_SIZE}px`
  const icon = document.createElement('i')
  icon.className = `mdi ${safeIcon(route.icon) || 'mdi-truck'}`
  icon.style.fontSize = '15px'
  element.append(icon)
  return L.marker(at, {
    pane: MAP_PANES.points.name,
    icon: L.divIcon({ html: element, className: 'core-map-pin-host', iconSize: [VEHICLE_SIZE, VEHICLE_SIZE] }),
    title: route.label,
    alt: route.label,
    keyboard: true,
  })
}

/** Chevrons every so many px along a path, turned the way it goes on screen. */
function arrowsAlong(path: CoreMapLatLng[], color: string, map: L.Map) {
  const screen = path.map((place) => map.latLngToLayerPoint(place))
  let next = ARROW_GAP / 2
  let walked = 0
  for (let index = 1; index < screen.length; index++) {
    const from = screen[index - 1]
    const to = screen[index]
    const length = from.distanceTo(to)
    const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
    while (next <= walked + length) {
      const share = length ? (next - walked) / length : 0
      const at = map.layerPointToLatLng(L.point(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share))
      const element = document.createElement('span')
      element.className = 'core-map-arrow mdi mdi-chevron-right'
      element.style.setProperty('--arrow', color)
      element.style.transform = `rotate(${angle}deg)`
      L.marker(at, {
        pane: MAP_PANES.routes.name,
        icon: L.divIcon({ html: element, className: 'core-map-pin-host', iconSize: [14, 14] }),
        interactive: false,
        keyboard: false,
      }).addTo(group)
      next += ARROW_GAP
    }
    walked += length
  }
}

function draw() {
  group.clearLayers()
  const map = context.map.value
  props.routes.forEach((route, index) => {
    if (route.path.length < 2) return
    const color = colors.value[index]
    const picked = sameId(route.id, selected.value)
    const text = mapTooltip(route.label, route.detail)
    const parts: L.Layer[] = []
    if (route.progress === undefined) {
      parts.push(line(route, route.path, color, picked))
    } else {
      const { at, travelled } = alongPath(route.path, route.progress)
      parts.push(line(route, route.path, color, picked, true), line(route, travelled, color, picked))
      parts.push(vehicle(route, at, color))
    }
    for (const part of parts) {
      if (text) part.bindTooltip(text, { sticky: !(part instanceof L.Marker), direction: 'top' })
      part.on('click', () => pick(route.id))
      part.addTo(group)
    }
    if (props.arrows && map) arrowsAlong(route.path, color, map)
  })
}

watch(
  () => props.routes,
  () => {
    draw()
    context.changed()
  },
  { deep: true },
)

watch([() => props.arrows, () => props.animated, selected, context.palette], draw)

watch(
  context.map,
  (map, _, onCleanup) => {
    draw()
    if (!map) return
    const redrawArrows = () => props.arrows && draw()
    map.on('zoomend', redrawArrows)
    onCleanup(() => map.off('zoomend', redrawArrows))
  },
  { immediate: true },
)
</script>

<style>
.core-map-arrow {
  display: block;
  width: 14px;
  height: 14px;
  font-size: 14px;
  line-height: 14px;
  color: var(--arrow);
  text-align: center;
  filter: drop-shadow(0 0 1px var(--color-surface));
  pointer-events: none;
}

.core-map-route--flow {
  animation: core-map-flow 1.2s linear infinite;
}

@keyframes core-map-flow {
  to {
    stroke-dashoffset: -22;
  }
}

@media (prefers-reduced-motion: reduce) {
  .core-map-route--flow {
    animation: none;
  }
}
</style>
