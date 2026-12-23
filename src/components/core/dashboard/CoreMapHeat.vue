<!--
  CoreMapHeat: where things gather, as a heat map, inside a CoreMap: orders, incidents, demand.

  - `points`: `{ lat, lng, weight? }`; a point counts its `weight` (1 by default).
  - `radius` and `blur`, in px, shape the spot of each point; `max` is the weight that piles up in
    one spot to reach the hottest colour (four times the heaviest point, by default).
  - The colours go from the primary to the danger tone, and show in the legend of the map with
    `scale-label`.
  - `label` names the layer in the layer switch; `visible` shows or hides it.

  <CoreMap :controls="['layers']">
    <CoreMapHeat label="Orders" scale-label="Orders" :points="orders" />
  </CoreMap>
-->
<template>
  <!-- Drawn on a canvas, in the map. -->
</template>

<script setup lang="ts">
import { watch } from 'vue'
import L from 'leaflet'
import { MAP_PANES, mixColor, scaleView, useCoreMap, useMapLayer, validPlace } from '@cornflow-ui/core/components/core/dashboard/mapModel'
import { i18n } from '@cornflow-ui/core/plugins/i18n'

defineOptions({ name: 'CoreMapHeat' })

export interface CoreMapHeatPoint {
  lat: number
  lng: number
  weight?: number
}

const props = withDefaults(
  defineProps<{
    points?: CoreMapHeatPoint[]
    radius?: number
    blur?: number
    max?: number
    opacity?: number
    scaleLabel?: string
    label?: string
    visible?: boolean
  }>(),
  {
    points: () => [],
    radius: 22,
    blur: 18,
    max: undefined,
    opacity: 0.8,
    scaleLabel: undefined,
    label: undefined,
    visible: true,
  },
)

/** How many of the heaviest points piled in one spot make it the hottest. */
const HOTTEST_SHARE = 4

const placed = () => props.points.filter((point) => validPlace(point.lat, point.lng))

/** The colours from cold to hot. */
function heatColors(): string[] {
  const palette = context.palette.value
  return [mixColor(palette.surface, palette.primary, 0.7), palette.success, palette.warning, palette.danger]
}

/** The map, taken before the layer joins it: the view of the layer reads its palette. */
const context = useCoreMap()

const { group } = useMapLayer(
  'heat',
  {
    view: () => ({
      label: props.label,
      color: context.palette.value.danger,
      scale: props.points.length
        ? scaleView({
            label: props.scaleLabel,
            min: 0,
            max: 1,
            colors: heatColors(),
            minLabel: i18n.global.t('dashboard.map.low'),
            maxLabel: i18n.global.t('dashboard.map.high'),
          })
        : null,
    }),
    places: () => placed().map((point) => [point.lat, point.lng]),
  },
  () => props.visible,
)

/** A canvas over the map, the size of it, drawn again after every move. */
class HeatLayer extends L.Layer {
  private canvas: HTMLCanvasElement | null = null

  onAdd(map: L.Map) {
    this.canvas = L.DomUtil.create('canvas', 'core-map-heat')
    map.getPane(MAP_PANES.heat.name)?.appendChild(this.canvas)
    map.on('moveend zoomend resize', this.redraw, this)
    map.on('zoomstart', this.hide, this)
    this.redraw()
    return this
  }

  onRemove(map: L.Map) {
    this.canvas?.remove()
    this.canvas = null
    map.off('moveend zoomend resize', this.redraw, this)
    map.off('zoomstart', this.hide, this)
    return this
  }

  private hide() {
    if (this.canvas) this.canvas.style.visibility = 'hidden'
  }

  redraw() {
    const map = (this as unknown as { _map?: L.Map })._map
    const canvas = this.canvas
    if (!map || !canvas) return
    const size = map.getSize()
    canvas.width = size.x
    canvas.height = size.y
    canvas.style.visibility = ''
    canvas.style.opacity = String(props.opacity)
    L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]))
    const draw = canvas.getContext('2d')
    if (!draw) return
    paint(draw, map, size)
  }
}

/** The spot one point leaves: a blurred disc, black, to be coloured afterwards. */
function brush(radius: number, blur: number): HTMLCanvasElement {
  const reach = radius + blur
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = reach * 2
  const draw = canvas.getContext('2d')!
  draw.shadowOffsetX = draw.shadowOffsetY = reach * 2
  draw.shadowBlur = blur
  draw.shadowColor = 'black'
  draw.beginPath()
  draw.arc(-reach, -reach, radius, 0, Math.PI * 2, true)
  draw.closePath()
  draw.fill()
  return canvas
}

/** 256 colours, from cold to hot, to turn each strength into its colour. */
function gradient(): Uint8ClampedArray {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 256
  const draw = canvas.getContext('2d')!
  const fill = draw.createLinearGradient(0, 0, 0, 256)
  const colors = heatColors()
  colors.forEach((color, index) => fill.addColorStop(0.15 + (0.85 * index) / (colors.length - 1), color))
  draw.fillStyle = fill
  draw.fillRect(0, 0, 1, 256)
  return draw.getImageData(0, 0, 1, 256).data
}

function paint(draw: CanvasRenderingContext2D, map: L.Map, size: L.Point) {
  const points = placed()
  if (!points.length) return
  const reach = props.radius + props.blur
  const spot = brush(props.radius, props.blur)
  const max = props.max ?? HOTTEST_SHARE * Math.max(...points.map((point) => point.weight ?? 1))
  for (const point of points) {
    const at = map.latLngToContainerPoint([point.lat, point.lng])
    if (at.x < -reach || at.y < -reach || at.x > size.x + reach || at.y > size.y + reach) continue
    draw.globalAlpha = Math.min(1, Math.max(0.02, (point.weight ?? 1) / max))
    draw.drawImage(spot, at.x - reach, at.y - reach)
  }
  const image = draw.getImageData(0, 0, size.x, size.y)
  const colors = gradient()
  for (let index = 0; index < image.data.length; index += 4) {
    const strength = image.data[index + 3]
    if (!strength) continue
    image.data[index] = colors[strength * 4]
    image.data[index + 1] = colors[strength * 4 + 1]
    image.data[index + 2] = colors[strength * 4 + 2]
  }
  draw.putImageData(image, 0, 0)
}

const heat = new HeatLayer()
group.addLayer(heat)

watch(
  () => props.points,
  () => {
    heat.redraw()
    context.changed()
  },
  { deep: true },
)

watch([() => props.radius, () => props.blur, () => props.max, () => props.opacity, context.palette], () =>
  heat.redraw(),
)
</script>

<style>
.core-map-heat {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
}
</style>
