<!--
  CoreMapAreas: a layer of areas, inside a CoreMap: delivery zones, regions coloured by a figure,
  the reach of a depot.

  - `areas`: `{ id, label?, detail?, value?, tone?, color?, polygon?, center?, radius? }`. An area
    is a `polygon` (`[lat, lng][]`, or several rings for holes and islands) or a circle of `radius`
    metres around `center`.
  - `geojson`: regions from a GeoJSON FeatureCollection (polygons and multipolygons). Each feature
    takes its id from `id-key` (or the feature's id), its name from `label-key` and its figure from
    `values` (by id) or `value-key`.
  - With figures, the areas are coloured on a scale shown in the legend of the map (`scale-label`,
    `formatter`); `midpoint` colours above and below it apart. Without them, by `tone` or `color`.
  - `label` names the layer in the layer switch; `visible` shows or hides it.
  - A click picks an area (the `v-model:selected` of the map); with a `name`, the selection is
    `{ layer: name, id }` (see CoreMapPoints).

  <CoreMap>
    <CoreMapAreas :geojson="regions" :values="demandByRegion" scale-label="Demand" />
    <CoreMapAreas :areas="[{ id: 'reach', center: [40.4, -3.7], radius: 25000, tone: 'info' }]" />
  </CoreMap>
-->
<template>
  <!-- Drawn by Leaflet, in the map. -->
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import L from 'leaflet'
import { formatChartNumber, toneColor } from '@cornflow-ui/core/components/core/dashboard/chartModel'
import {
  MAP_PANES,
  flattenPlaces,
  mapTooltip,
  sameId,
  scaleColors,
  scaleView,
  useCoreMap,
  useMapLayer,
  valueColor,
  type CoreMapId,
  type CoreMapLatLng,
} from '@cornflow-ui/core/components/core/dashboard/mapModel'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreMapAreas' })

/** An area on the map: a polygon, or a circle around a place. */
export interface CoreMapArea {
  id: CoreMapId
  label?: string
  detail?: string
  value?: number | null
  tone?: CoreTone
  color?: string
  polygon?: CoreMapLatLng[] | CoreMapLatLng[][] | CoreMapLatLng[][][]
  center?: CoreMapLatLng
  /** Metres. */
  radius?: number
}

/** The part of GeoJSON the layer reads. */
export interface CoreMapGeoJson {
  type?: string
  features: {
    id?: string | number
    properties?: Record<string, unknown> | null
    geometry: { type: string; coordinates: unknown } | null
  }[]
}

const props = withDefaults(
  defineProps<{
    areas?: CoreMapArea[]
    geojson?: CoreMapGeoJson
    idKey?: string
    labelKey?: string
    valueKey?: string
    values?: Record<string, number>
    midpoint?: number
    scaleLabel?: string
    formatter?: (value: number) => string
    opacity?: number
    label?: string
    name?: string
    visible?: boolean
  }>(),
  {
    areas: () => [],
    geojson: undefined,
    idKey: 'id',
    labelKey: 'name',
    valueKey: undefined,
    values: undefined,
    midpoint: undefined,
    scaleLabel: undefined,
    formatter: undefined,
    opacity: 0.55,
    label: undefined,
    name: undefined,
    visible: true,
  },
)

type Ring = CoreMapLatLng[]

const swap = (ring: unknown): Ring => (ring as [number, number][]).map(([lng, lat]) => [lat, lng])

/** The features of the GeoJSON as areas: its [lng, lat] turned into [lat, lng]. */
const featureAreas = computed<CoreMapArea[]>(() =>
  (props.geojson?.features ?? []).flatMap((feature, index) => {
    const geometry = feature.geometry
    if (!geometry) return []
    let polygon: CoreMapArea['polygon']
    if (geometry.type === 'Polygon') polygon = (geometry.coordinates as unknown[]).map(swap)
    else if (geometry.type === 'MultiPolygon')
      polygon = (geometry.coordinates as unknown[][]).map((rings) => rings.map(swap))
    else return []
    const properties = feature.properties ?? {}
    const id = (properties[props.idKey] as CoreMapId | undefined) ?? feature.id ?? index
    const fromValues = props.values?.[String(id)]
    const fromProperty = props.valueKey ? Number(properties[props.valueKey]) : undefined
    return [
      {
        id,
        label: properties[props.labelKey] != null ? String(properties[props.labelKey]) : undefined,
        value: fromValues ?? (Number.isFinite(fromProperty) ? fromProperty : undefined),
        polygon,
      },
    ]
  }),
)

const allAreas = computed(() => [...featureAreas.value, ...props.areas])

const figures = computed(() =>
  allAreas.value.map((area) => area.value).filter((value): value is number => typeof value === 'number' && Number.isFinite(value)),
)

const range = computed(() =>
  figures.value.length ? { min: Math.min(...figures.value), max: Math.max(...figures.value) } : null,
)

const format = (value: number) => (props.formatter ?? formatChartNumber)(value)

/** Every corner of an area, flattened. */
function corners(area: CoreMapArea): CoreMapLatLng[] {
  return area.center ? [area.center] : flattenPlaces(area.polygon)
}

/** The middle of an area, to tell whether it falls inside a stretch picked on the map. */
function middle(area: CoreMapArea): CoreMapLatLng | null {
  const places = corners(area)
  if (!places.length) return null
  return [
    places.reduce((sum, place) => sum + place[0], 0) / places.length,
    places.reduce((sum, place) => sum + place[1], 0) / places.length,
  ]
}

/** The map, taken before the layer joins it: the view of the layer reads its palette. */
const context = useCoreMap()

const { group, selected, pick } = useMapLayer(
  'areas',
  {
    name: () => props.name,
    view: () => ({
      label: props.label,
      color: allAreas.value[0] ? fillOf(allAreas.value[0]) : undefined,
      scale: range.value
        ? scaleView({
            label: props.scaleLabel,
            min: range.value.min,
            max: range.value.max,
            midpoint: props.midpoint,
            colors: scaleColors(context.palette.value, props.midpoint !== undefined),
            format,
          })
        : null,
    }),
    places: () => allAreas.value.flatMap(corners),
    find: (id) => {
      const area = allAreas.value.find((item) => sameId(item.id, id))
      return area ? { kind: 'area', item: area } : null
    },
    within: (bounds) =>
      allAreas.value.filter((area) => {
        const place = middle(area)
        return place !== null && bounds.contains(place)
      }).map((area) => area.id),
  },
  () => props.visible,
)

function fillOf(area: CoreMapArea): string {
  if (typeof area.value === 'number' && range.value)
    return valueColor(context.palette.value, area.value, { ...range.value, midpoint: props.midpoint })
  return area.color ?? toneColor(context.palette.value, area.tone ?? 'primary')
}

function style(area: CoreMapArea, picked: boolean, hovered = false): L.PathOptions {
  const palette = context.palette.value
  return {
    pane: MAP_PANES.areas.name,
    fillColor: fillOf(area),
    fillOpacity: picked ? Math.min(1, props.opacity + 0.2) : props.opacity,
    color: picked || hovered ? palette.text : palette.surface,
    weight: picked ? 3 : hovered ? 2 : 1.5,
    opacity: picked || hovered ? 0.9 : 0.8,
  }
}

function draw() {
  group.clearLayers()
  for (const area of allAreas.value) {
    const picked = sameId(area.id, selected.value)
    let shape: L.Path
    if (area.center && area.radius) shape = L.circle(area.center, { radius: area.radius, ...style(area, picked) })
    else if (area.polygon?.length) shape = L.polygon(area.polygon as L.LatLngExpression[][], style(area, picked))
    else continue
    const figure = typeof area.value === 'number' ? format(area.value) : undefined
    const detail = [figure && props.scaleLabel ? `${props.scaleLabel}: ${figure}` : figure, area.detail]
      .filter(Boolean)
      .join(' · ')
    const text = mapTooltip(area.label, detail || undefined)
    if (text) shape.bindTooltip(text, { sticky: true })
    shape.on('mouseover', () => shape.setStyle(style(area, picked, true)))
    shape.on('mouseout', () => shape.setStyle(style(area, picked)))
    shape.on('click', () => pick(area.id))
    shape.addTo(group)
  }
}

watch(
  allAreas,
  () => {
    draw()
    context.changed()
  },
  { deep: true },
)

watch([() => props.opacity, () => props.midpoint, selected, context.palette], draw)

watch(context.map, draw, { immediate: true })
</script>
