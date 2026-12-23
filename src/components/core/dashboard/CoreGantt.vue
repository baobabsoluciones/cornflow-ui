<!--
  CoreGantt: rows on a timeline, each with its bars (the jobs of a machine, the trips of a vehicle,
  the shifts of a person). The labels stay in view when it scrolls sideways, the header when it
  scrolls down.

  - `rows`: `{ id, label, caption?, group? }`. Rows with a `group` gather under a header that
    folds them and draws the span of their bars.
  - `bars`: `{ id, row, start, end, label?, caption?, tone?, color?, progress?, segments?, warning? }`.
    Bars that overlap in a row sit one under the other. `progress` (0–100) fills the bar up to
    it; `segments` mark parts inside it (a stop, a set-up) with their own tone; `warning` puts a
    sign on the bar and is read after its label.
  - `points`: `{ id, row, at, label?, icon?, tone? }`, moments in a row (a delivery, a check).
  - `markers`: `{ at, label?, tone? }` vertical lines; `ranges`: `{ from, to, label?, tone? }`
    shaded spans across every row (a stop of the plant, the frozen horizon).
  - `start` / `end`: the window; without them, the span of the bars.
  - `v-model:scale`: `hour`, `day`, `week` or `month`; without it the scale follows the window.
    `scales` shows a switch between those given that fit the window: a scale that would need more
    than 5000 columns (hours over about 200 days) is not offered, and one asked for that does not
    fit gives way to the next coarser one, so no bar is left outside the window.
  - `v-model:selected`: the id of the bar picked; a click also emits `select` with the bar, and a
    click on a point emits `select-point`.
  - The line of now shows while now is in the window (`show-now`), and the Gantt opens scrolled to
    it. The columns widen to fill the width when they are few.
  - Slots `row` (`{ row }`) and `bar` (`{ bar }`): the label of a row, the content of a bar.
  - `scrollToTime(time)` (exposed) brings a moment into view.

  <CoreGantt :rows="machines" :bars="jobs" :markers="[{ at: cutOff, label: 'Cut-off' }]"
    v-model:selected="job" />
-->
<template>
  <section class="core-gantt">
    <header
      v-if="title || offeredScales.length > 1"
      class="core-gantt__toolbar"
    >
      <h3
        v-if="title"
        class="core-gantt__title"
      >
        {{ title }}
      </h3>
      <CoreSegmentedControl
        v-if="offeredScales.length > 1"
        :model-value="activeScale"
        size="small"
        variant="soft"
        :options="offeredScales.map((key) => ({ value: key, label: t(`dashboard.gantt.scales.${key}`) }))"
        @update:model-value="scale = $event as CoreGanttScale"
      />
    </header>

    <p
      v-if="!rows.length"
      class="core-gantt__empty"
    >
      {{ t('dashboard.gantt.empty') }}
    </p>

    <div
      v-else
      ref="scroller"
      class="core-gantt__scroll"
      :style="{ maxHeight: maxHeight ? `${maxHeight}px` : undefined }"
      @scroll="onScroll"
    >
      <div
        class="core-gantt__canvas"
        :style="{ width: `${labelWidth + timelineWidth}px` }"
      >
        <div class="core-gantt__head">
          <div
            class="core-gantt__corner"
            :style="{ width: `${labelWidth}px` }"
          >
            {{ rowsTitle }}
          </div>
          <div
            class="core-gantt__ruler"
            :style="{ width: `${timelineWidth}px` }"
            aria-hidden="true"
          >
            <span
              v-for="group in headerGroups"
              :key="`g-${group.start}`"
              class="core-gantt__group-cell"
              :style="{ left: `${group.left}px`, width: `${group.width}px` }"
            ><span
              class="core-gantt__group-text"
              :style="{ left: `${labelWidth + 8}px` }"
            >{{ group.label }}</span></span>
            <span
              v-for="(unit, index) in units"
              :key="`u-${unit.start}`"
              class="core-gantt__unit-cell"
              :class="{ 'is-weekend': weekendUnits[index], 'is-now': nowUnit === index }"
              :style="{ left: `${index * columnWidth}px`, width: `${columnWidth}px` }"
            >{{ unitLabel(unit.start) }}</span>
          </div>
        </div>

        <div
          class="core-gantt__body"
          :style="{ height: `${bodyHeight}px` }"
        >
          <div
            class="core-gantt__overlay"
            :style="{ left: `${labelWidth}px`, width: `${timelineWidth}px` }"
            aria-hidden="true"
          >
            <span
              v-for="(unit, index) in weekendUnits"
              v-show="unit"
              :key="`w-${index}`"
              class="core-gantt__weekend"
              :style="{ left: `${index * columnWidth}px`, width: `${columnWidth}px` }"
            />
            <span
              v-for="(range, index) in shownRanges"
              :key="`r-${index}`"
              class="core-gantt__range"
              :class="`core-tone--${range.tone ?? 'neutral'}`"
              :style="{ left: `${range.left}px`, width: `${range.width}px` }"
            >
              <span
                v-if="range.label"
                class="core-gantt__range-label"
              >{{ range.label }}</span>
            </span>
            <span
              v-for="(marker, index) in shownMarkers"
              :key="`m-${index}`"
              class="core-gantt__marker"
              :class="`core-tone--${marker.tone ?? 'neutral'}`"
              :style="{ left: `${marker.left}px` }"
            >
              <span
                v-if="marker.label"
                class="core-gantt__marker-label"
              >{{ marker.label }}</span>
            </span>
            <span
              v-if="nowLeft !== null"
              class="core-gantt__now"
              :style="{ left: `${nowLeft}px` }"
            >
              <span class="core-gantt__marker-label">{{ t('dashboard.gantt.now') }}</span>
            </span>
          </div>

          <div
            v-for="line in visibleLines"
            :key="line.key"
            class="core-gantt__row"
            :class="{ 'is-group': line.kind === 'group' }"
            :style="{ top: `${line.top}px`, height: `${line.height}px` }"
          >
            <div
              class="core-gantt__label"
              :style="{ width: `${labelWidth}px` }"
            >
              <button
                v-if="line.kind === 'group'"
                type="button"
                class="core-gantt__group-toggle"
                :aria-expanded="!collapsed.has(line.group)"
                @click="toggle(line.group)"
              >
                <CoreIcon
                  :name="collapsed.has(line.group) ? 'mdi-chevron-right' : 'mdi-chevron-down'"
                  :size="16"
                />
                <span class="core-gantt__label-text">{{ line.group }}</span>
                <span class="core-gantt__group-count">{{ line.count }}</span>
              </button>
              <slot
                v-else
                name="row"
                :row="line.row"
              >
                <span class="core-gantt__label-text">{{ line.row.label }}</span>
                <span
                  v-if="line.row.caption"
                  class="core-gantt__label-caption"
                >{{ line.row.caption }}</span>
              </slot>
            </div>
            <div
              class="core-gantt__track"
              :style="{ width: `${timelineWidth}px` }"
            >
              <span
                v-if="line.kind === 'group' && line.span"
                class="core-gantt__summary"
                :style="{ left: `${line.span.left}px`, width: `${line.span.width}px` }"
                aria-hidden="true"
              />
              <template v-if="line.kind === 'row'">
                <button
                  v-for="piece in line.bars"
                  :key="piece.bar.id"
                  type="button"
                  class="core-gantt__bar"
                  :class="[
                    `core-tone--${piece.bar.tone ?? 'primary'}`,
                    {
                      'is-selected': piece.bar.id === selected,
                      'is-narrow': piece.width < 36,
                      'is-cut-start': piece.cutStart,
                      'is-cut-end': piece.cutEnd,
                      'has-warning': piece.bar.warning,
                      'has-progress': piece.bar.progress !== undefined,
                    },
                  ]"
                  :style="{
                    left: `${piece.left}px`,
                    width: `${piece.width}px`,
                    top: `${ROW_PADDING + piece.lane * laneHeight}px`,
                    height: `${laneHeight - 6}px`,
                    '--progress': piece.bar.progress !== undefined ? `${clampProgress(piece.bar.progress)}%` : undefined,
                    ...(piece.bar.color ? { '--tone': piece.bar.color } : {}),
                  }"
                  :title="describe(piece.bar)"
                  :aria-label="describe(piece.bar)"
                  :aria-pressed="piece.bar.id === selected"
                  @click="choose(piece.bar)"
                >
                  <span
                    v-for="(segment, index) in piece.segments"
                    :key="index"
                    class="core-gantt__segment"
                    :class="segment.tone ? `core-tone--${segment.tone}` : 'is-hatched'"
                    :style="{
                      left: `${segment.left}px`,
                      width: `${segment.width}px`,
                      ...(segment.color ? { '--tone': segment.color } : {}),
                    }"
                  />
                  <span class="core-gantt__bar-content">
                    <slot
                      name="bar"
                      :bar="piece.bar"
                    >
                      <span
                        v-if="piece.width >= 36"
                        class="core-gantt__bar-label"
                      >{{ piece.bar.label }}</span>
                      <span
                        v-if="piece.bar.caption && piece.width >= 140"
                        class="core-gantt__bar-caption"
                      >{{ piece.bar.caption }}</span>
                    </slot>
                  </span>
                  <CoreIcon
                    v-if="piece.bar.warning"
                    name="mdi-alert"
                    :size="12"
                    class="core-gantt__warning"
                  />
                </button>
                <button
                  v-for="point in line.points"
                  :key="point.point.id"
                  type="button"
                  class="core-gantt__point"
                  :class="`core-tone--${point.point.tone ?? 'neutral'}`"
                  :style="{ left: `${point.left}px` }"
                  :title="describePoint(point.point)"
                  :aria-label="describePoint(point.point)"
                  @click="emit('select-point', point.point)"
                >
                  <CoreIcon
                    v-if="point.point.icon"
                    :name="point.point.icon"
                    :size="12"
                  />
                </button>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreSegmentedControl from '@cornflow-ui/core/components/core/CoreSegmentedControl.vue'
import {
  GANTT_SCALES,
  addDays,
  assignLanes,
  dayKey,
  formatDayRange,
  formatTime,
  scaleFor,
  startOfUnit,
  toTime,
  unitFits,
  unitsBetween,
  type CoreGanttScale,
  type CoreTimeSpan,
  type CoreTimeValue,
} from '@cornflow-ui/core/components/core/dashboard/timeModel'
import { i18n } from '@cornflow-ui/core/plugins/i18n'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreGantt' })

export interface CoreGanttRow {
  id: string | number
  label: string
  caption?: string
  group?: string
}

export interface CoreGanttSegment {
  start: CoreTimeValue
  end: CoreTimeValue
  tone?: CoreTone
  color?: string
  label?: string
}

export interface CoreGanttBar {
  id: string | number
  row: string | number
  start: CoreTimeValue
  end: CoreTimeValue
  label?: string
  caption?: string
  tone?: CoreTone
  /** Any CSS colour; wins over `tone`. */
  color?: string
  /** 0–100. */
  progress?: number
  segments?: CoreGanttSegment[]
  warning?: string
}

export interface CoreGanttPoint {
  id: string | number
  row: string | number
  at: CoreTimeValue
  label?: string
  icon?: string
  tone?: CoreTone
}

export interface CoreGanttMarker {
  at: CoreTimeValue
  label?: string
  tone?: CoreTone
}

export interface CoreGanttRange {
  from: CoreTimeValue
  to: CoreTimeValue
  label?: string
  tone?: CoreTone
}

const props = withDefaults(
  defineProps<{
    rows?: CoreGanttRow[]
    bars?: CoreGanttBar[]
    points?: CoreGanttPoint[]
    markers?: CoreGanttMarker[]
    ranges?: CoreGanttRange[]
    start?: CoreTimeValue
    end?: CoreTimeValue
    scales?: CoreGanttScale[]
    title?: string
    rowsTitle?: string
    labelWidth?: number
    laneHeight?: number
    maxHeight?: number
    showNow?: boolean
    weekStartsOn?: number
  }>(),
  {
    rows: () => [],
    bars: () => [],
    points: () => [],
    markers: () => [],
    ranges: () => [],
    start: undefined,
    end: undefined,
    scales: () => [],
    title: undefined,
    rowsTitle: '',
    labelWidth: 200,
    laneHeight: 30,
    maxHeight: 560,
    showNow: true,
    weekStartsOn: 1,
  },
)

const scale = defineModel<CoreGanttScale | undefined>('scale', { default: undefined })
const selected = defineModel<string | number | null>('selected', { default: null })

const emit = defineEmits<{ select: [bar: CoreGanttBar]; 'select-point': [point: CoreGanttPoint] }>()

const t = (key: string) => i18n.global.t(key)

const ROW_PADDING = 4
const GROUP_HEIGHT = 30

/** The bars with their moments read once; those that cannot be read are left out. */
const timedBars = computed(() =>
  props.bars.flatMap((bar) => {
    const start = toTime(bar.start)
    const end = toTime(bar.end)
    return Number.isNaN(start) || Number.isNaN(end) ? [] : [{ bar, start, end: Math.max(end, start) }]
  }),
)

/** The window asked for, or the span of the bars, before it is fitted to the columns. */
const rawWindow = computed<CoreTimeSpan>(() => {
  const starts = timedBars.value.map((item) => item.start)
  const ends = timedBars.value.map((item) => item.end)
  const fallback = toTime(dayKey(new Date()))
  const start = props.start !== undefined ? toTime(props.start) : starts.length ? Math.min(...starts) : fallback
  let end = props.end !== undefined ? toTime(props.end) : ends.length ? Math.max(...ends) : toTime(addDays(dayKey(start), 7))
  if (!(end > start)) end = start + 3_600_000
  return { start, end }
})

/** The scales from the finest to the coarsest. */
const SCALE_ORDER: CoreGanttScale[] = ['hour', 'day', 'week', 'month']

/** Whether a scale draws the whole window within the columns a timeline can hold. */
const fitsWindow = (key: CoreGanttScale) =>
  unitFits(rawWindow.value.start, rawWindow.value.end, GANTT_SCALES[key].unit, props.weekStartsOn)

/** The scales of the switch that fit the window. */
const offeredScales = computed(() => props.scales.filter(fitsWindow))

const activeScale = computed<CoreGanttScale>(() => {
  const asked = scale.value ?? scaleFor(rawWindow.value.end - rawWindow.value.start)
  if (fitsWindow(asked)) return asked
  return SCALE_ORDER.slice(SCALE_ORDER.indexOf(asked)).find(fitsWindow) ?? 'month'
})

const activeScaleDef = computed(() => GANTT_SCALES[activeScale.value])

const units = computed(() =>
  unitsBetween(rawWindow.value.start, rawWindow.value.end, activeScaleDef.value.unit, props.weekStartsOn),
)

const windowStart = computed(() => units.value[0]?.start ?? rawWindow.value.start)
const windowEnd = computed(() => units.value[units.value.length - 1]?.end ?? rawWindow.value.end)

const scroller = ref<HTMLElement | null>(null)
const viewWidth = ref(0)
const viewHeight = ref(0)

/** The width of a column: the scale's, or wider when the columns would not fill the view. */
const columnWidth = computed(() => {
  const free = viewWidth.value - props.labelWidth - 2
  const count = units.value.length
  return count && free > count * activeScaleDef.value.width ? free / count : activeScaleDef.value.width
})

const timelineWidth = computed(() => units.value.length * columnWidth.value)

/** The position of a moment on the timeline, in px; each column keeps its width. */
function x(time: number): number {
  const list = units.value
  if (!list.length) return 0
  if (time <= list[0].start) return 0
  if (time >= list[list.length - 1].end) return timelineWidth.value
  let low = 0
  let high = list.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (list[middle].start <= time) low = middle
    else high = middle - 1
  }
  const unit = list[low]
  return (low + (time - unit.start) / (unit.end - unit.start)) * columnWidth.value
}

const inWindow = (time: number) => time >= windowStart.value && time <= windowEnd.value

const weekendUnits = computed(() =>
  units.value.map(
    (unit) => activeScaleDef.value.unit === 'day' && [0, 6].includes(new Date(unit.start).getDay()),
  ),
)

const nowUnit = computed(() => {
  const now = Date.now()
  return units.value.findIndex((unit) => unit.start <= now && now < unit.end)
})

function unitLabel(time: number): string {
  switch (activeScale.value) {
    case 'hour':
      return formatTime(time, { hour: 'numeric' })
    case 'day':
      return formatTime(time, { weekday: 'short', day: 'numeric' })
    case 'week':
      return String(new Date(time).getDate())
    case 'month':
      return formatTime(time, { month: 'short' })
  }
}

function groupLabel(time: number): string {
  switch (activeScaleDef.value.group) {
    case 'day':
      return formatTime(time, { weekday: 'long', day: 'numeric', month: 'long' })
    case 'week': {
      const day = dayKey(time)
      return formatDayRange(day, addDays(day, 6))
    }
    case 'month':
      return formatTime(time, { month: 'long', year: 'numeric' })
    case 'year':
      return String(new Date(time).getFullYear())
  }
}

const headerGroups = computed(() =>
  unitsBetween(windowStart.value, windowEnd.value, activeScaleDef.value.group, props.weekStartsOn).map((group) => {
    const left = x(Math.max(group.start, windowStart.value))
    return {
      start: group.start,
      left,
      width: x(Math.min(group.end, windowEnd.value)) - left,
      label: groupLabel(Math.max(group.start, startOfUnit(windowStart.value, activeScaleDef.value.group, props.weekStartsOn))),
    }
  }),
)

const shownRanges = computed(() =>
  props.ranges.flatMap((range) => {
    const from = toTime(range.from)
    const to = toTime(range.to)
    if (Number.isNaN(from) || Number.isNaN(to) || to <= windowStart.value || from >= windowEnd.value) return []
    const left = x(from)
    return [{ ...range, left, width: Math.max(2, x(to) - left) }]
  }),
)

const shownMarkers = computed(() =>
  props.markers.flatMap((marker) => {
    const at = toTime(marker.at)
    return Number.isNaN(at) || !inWindow(at) ? [] : [{ ...marker, left: x(at) }]
  }),
)

const nowLeft = computed(() => {
  const now = Date.now()
  return props.showNow && inWindow(now) ? x(now) : null
})

/* Rows and groups */

const collapsed = ref(new Set<string>())

function toggle(group: string) {
  const next = new Set(collapsed.value)
  if (next.has(group)) next.delete(group)
  else next.add(group)
  collapsed.value = next
}

interface BarPiece {
  bar: CoreGanttBar
  left: number
  width: number
  lane: number
  cutStart: boolean
  cutEnd: boolean
  segments: { left: number; width: number; tone?: CoreTone; color?: string }[]
}

type Line =
  | { kind: 'group'; key: string; group: string; count: number; span: { left: number; width: number } | null; top: number; height: number }
  | {
      kind: 'row'
      key: string
      row: CoreGanttRow
      bars: BarPiece[]
      points: { point: CoreGanttPoint; left: number }[]
      top: number
      height: number
    }

const barsByRow = computed(() => {
  const byRow = new Map<string | number, typeof timedBars.value>()
  for (const item of timedBars.value) {
    if (item.end <= windowStart.value || item.start >= windowEnd.value) continue
    const list = byRow.get(item.bar.row) ?? []
    list.push(item)
    byRow.set(item.bar.row, list)
  }
  return byRow
})

function rowBars(row: CoreGanttRow): { pieces: BarPiece[]; lanes: number } {
  const items = barsByRow.value.get(row.id) ?? []
  const { lanes, count } = assignLanes(items)
  const pieces = items.map((item, index) => {
    const left = x(item.start)
    const width = Math.max(4, x(item.end) - left)
    const segments = (item.bar.segments ?? []).flatMap((segment) => {
      const from = Math.max(toTime(segment.start), item.start)
      const to = Math.min(toTime(segment.end), item.end)
      if (!(to > from)) return []
      const segmentLeft = x(from) - left
      return [{ left: segmentLeft, width: Math.max(2, x(to) - left - segmentLeft), tone: segment.tone, color: segment.color }]
    })
    return {
      bar: item.bar,
      left,
      width,
      lane: lanes[index],
      cutStart: item.start < windowStart.value,
      cutEnd: item.end > windowEnd.value,
      segments,
    }
  })
  return { pieces, lanes: Math.max(1, count) }
}

const lines = computed<Line[]>(() => {
  const order: (string | null)[] = []
  const byGroup = new Map<string | null, CoreGanttRow[]>()
  for (const row of props.rows) {
    const group = row.group ?? null
    if (!byGroup.has(group)) {
      byGroup.set(group, [])
      order.push(group)
    }
    byGroup.get(group)!.push(row)
  }
  const result: Line[] = []
  let top = 0
  for (const group of order) {
    const rows = byGroup.get(group)!
    if (group !== null) {
      const items = rows.flatMap((row) => barsByRow.value.get(row.id) ?? [])
      const from = Math.min(...items.map((item) => item.start))
      const to = Math.max(...items.map((item) => item.end))
      result.push({
        kind: 'group',
        key: `group-${group}`,
        group,
        count: rows.length,
        span: items.length ? { left: x(from), width: Math.max(4, x(to) - x(from)) } : null,
        top,
        height: GROUP_HEIGHT,
      })
      top += GROUP_HEIGHT
      if (collapsed.value.has(group)) continue
    }
    for (const row of rows) {
      const { pieces, lanes } = rowBars(row)
      const height = lanes * props.laneHeight + ROW_PADDING * 2 - 6
      const points = props.points.flatMap((point) => {
        const at = toTime(point.at)
        return point.row === row.id && !Number.isNaN(at) && inWindow(at) ? [{ point, left: x(at) }] : []
      })
      result.push({ kind: 'row', key: `row-${row.id}`, row, bars: pieces, points, top, height })
      top += height
    }
  }
  return result
})

const bodyHeight = computed(() => {
  const last = lines.value[lines.value.length - 1]
  return last ? last.top + last.height : 0
})

/* Only the rows in view are drawn. */

const scrollTop = ref(0)
const HEAD_HEIGHT = 52
const OVERSCAN = 240

function onScroll() {
  scrollTop.value = scroller.value?.scrollTop ?? 0
}

const visibleLines = computed(() => {
  if (!viewHeight.value) return lines.value
  const from = scrollTop.value - HEAD_HEIGHT - OVERSCAN
  const to = scrollTop.value + viewHeight.value + OVERSCAN
  return lines.value.filter((line) => line.top + line.height >= from && line.top <= to)
})

let resizeObserver: ResizeObserver | undefined

onMounted(() => {
  if (typeof ResizeObserver !== 'function' || !scroller.value) return
  let first = true
  resizeObserver = new ResizeObserver(async () => {
    viewHeight.value = scroller.value?.clientHeight ?? 0
    viewWidth.value = scroller.value?.clientWidth ?? 0
    if (!first) return
    first = false
    await nextTick()
    if (nowLeft.value !== null) scrollToTime(Date.now())
  })
  resizeObserver.observe(scroller.value)
})

onBeforeUnmount(() => resizeObserver?.disconnect())

/** Brings a moment into view, a little in from the left edge of the timeline. */
function scrollToTime(time: CoreTimeValue) {
  const at = toTime(time)
  if (!scroller.value || Number.isNaN(at)) return
  scroller.value.scrollLeft = Math.max(0, x(at) - columnWidth.value * 2)
}

defineExpose({ scrollToTime })

/* Texts */

const clampProgress = (value: number) => Math.min(100, Math.max(0, value))

function when(start: CoreTimeValue, end?: CoreTimeValue) {
  const options: Intl.DateTimeFormatOptions =
    activeScale.value === 'hour'
      ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short', year: 'numeric' }
  return end === undefined ? formatTime(start, options) : `${formatTime(start, options)} – ${formatTime(end, options)}`
}

function describe(bar: CoreGanttBar) {
  return [
    bar.label,
    when(bar.start, bar.end),
    bar.caption,
    bar.progress !== undefined ? `${clampProgress(bar.progress)}%` : '',
    bar.warning,
  ]
    .filter(Boolean)
    .join(' · ')
}

const describePoint = (point: CoreGanttPoint) => [point.label, when(point.at)].filter(Boolean).join(' · ')

function choose(bar: CoreGanttBar) {
  selected.value = bar.id
  emit('select', bar)
}
</script>

<style scoped>
.core-gantt {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-family: var(--font-sans);
  color: var(--color-text);
}

.core-gantt__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--spacing) * 3);
  padding-bottom: calc(var(--spacing) * 3);
}

.core-gantt__title {
  margin: 0;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
}

.core-gantt__empty {
  margin: 0;
  padding: calc(var(--spacing) * 8) 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  text-align: center;
}

.core-gantt__scroll {
  position: relative;
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.core-gantt__canvas {
  position: relative;
  min-width: 100%;
}

/* Header */

.core-gantt__head {
  position: sticky;
  top: 0;
  z-index: 4;
  display: flex;
  height: 52px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}

.core-gantt__corner {
  position: sticky;
  left: 0;
  z-index: 1;
  display: flex;
  flex: none;
  align-items: flex-end;
  box-sizing: border-box;
  padding: 0 calc(var(--spacing) * 3) calc(var(--spacing) * 2);
  border-right: 1px solid var(--color-border);
  background: var(--color-surface);
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-subtle);
  text-transform: uppercase;
}

.core-gantt__ruler {
  position: relative;
  flex: none;
}

.core-gantt__group-cell,
.core-gantt__unit-cell {
  position: absolute;
  box-sizing: border-box;
  overflow: hidden;
  white-space: nowrap;
}

.core-gantt__group-cell {
  top: 0;
  height: 26px;
  padding-top: 6px;
  border-left: 1px solid var(--color-border);
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
  overflow: visible;
  clip-path: inset(0);
  text-transform: capitalize;
}

/* The name of a group stays at the left edge while its columns are in view. */
.core-gantt__group-text {
  position: sticky;
  padding: 0 calc(var(--spacing) * 2);
}

.core-gantt__unit-cell {
  top: 26px;
  height: 26px;
  padding-top: 5px;
  border-left: 1px solid var(--color-border);
  font-size: var(--text-xs);
  color: var(--color-text-subtle);
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.core-gantt__unit-cell.is-weekend {
  background: var(--color-surface-muted);
}

.core-gantt__unit-cell.is-now {
  color: var(--color-primary);
  font-weight: var(--font-weight-bold);
}

/* Body */

.core-gantt__body {
  position: relative;
}

.core-gantt__overlay {
  position: absolute;
  top: 0;
  bottom: 0;
  pointer-events: none;
}

.core-gantt__weekend {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--color-surface-muted);
}

.core-gantt__range {
  position: absolute;
  top: 0;
  bottom: 0;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--tone) 14%, transparent) 0 6px,
    color-mix(in srgb, var(--tone) 6%, transparent) 6px 12px
  );
}

.core-gantt__range-label,
.core-gantt__marker-label {
  position: sticky;
  z-index: 2;
  top: 4px;
  display: inline-block;
  margin: 4px 0 0 4px;
  padding: 0 calc(var(--spacing) * 1.5);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  white-space: nowrap;
}

.core-gantt__marker,
.core-gantt__now {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 2;
  width: 0;
  border-left: 2px dashed var(--tone);
}

.core-gantt__now {
  border-left: 2px solid var(--color-danger);
}

.core-gantt__now .core-gantt__marker-label {
  background: var(--color-danger);
  color: var(--color-on-primary);
  font-weight: var(--font-weight-medium);
}

.core-gantt__row {
  position: absolute;
  right: 0;
  left: 0;
  display: flex;
  box-sizing: border-box;
  border-bottom: 1px solid var(--color-border);
}

.core-gantt__row:hover .core-gantt__track {
  background-color: color-mix(in srgb, var(--color-surface-hover) 60%, transparent);
}

.core-gantt__label {
  position: sticky;
  left: 0;
  z-index: 3;
  display: flex;
  flex: none;
  flex-direction: column;
  justify-content: center;
  box-sizing: border-box;
  min-width: 0;
  padding: 0 calc(var(--spacing) * 3);
  border-right: 1px solid var(--color-border);
  background: var(--color-surface);
}

.core-gantt__row:hover .core-gantt__label {
  background-image: linear-gradient(var(--color-surface-hover), var(--color-surface-hover));
}

.core-gantt__label-text {
  min-width: 0;
  overflow: hidden;
  font-size: var(--text-sm);
  font-weight: var(--font-weight-medium);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.core-gantt__label-caption {
  overflow: hidden;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.core-gantt__row.is-group {
  background: var(--color-surface-muted);
}

.core-gantt__row.is-group .core-gantt__label {
  background: var(--color-surface-muted);
}

.core-gantt__group-toggle {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1);
  margin: 0 0 0 calc(var(--spacing) * -1.5);
  padding: 2px calc(var(--spacing) * 1.5) 2px 2px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  color: var(--color-text);
  cursor: pointer;
}

.core-gantt__group-toggle:hover,
.core-gantt__group-toggle:focus-visible {
  outline: none;
  background: var(--color-surface-hover);
}

.core-gantt__group-count {
  font-size: var(--text-xs);
  color: var(--color-text-subtle);
}

.core-gantt__track {
  position: relative;
  flex: none;
}

.core-gantt__summary {
  position: absolute;
  top: 50%;
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--color-text-subtle);
  opacity: 0.5;
  transform: translateY(-50%);
}

.core-gantt__bar {
  position: absolute;
  z-index: 1;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  min-width: 4px;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--tone);
  font: inherit;
  color: var(--color-on-primary);
  text-align: left;
  cursor: pointer;
  transition: box-shadow var(--duration-fast) var(--ease-standard);
}

.core-gantt__bar.has-progress {
  background: linear-gradient(
    to right,
    var(--tone) var(--progress),
    color-mix(in srgb, var(--tone) 50%, var(--color-surface)) var(--progress)
  );
}

.core-gantt__bar:hover {
  box-shadow: var(--shadow-sm);
  filter: brightness(1.06);
}

.core-gantt__bar:focus-visible,
.core-gantt__bar.is-selected {
  outline: 2px solid var(--color-text);
  outline-offset: 1px;
}

.core-gantt__bar.is-cut-start {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.core-gantt__bar.is-cut-end {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.core-gantt__segment {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--tone);
}

.core-gantt__segment.is-hatched {
  background: repeating-linear-gradient(
    135deg,
    rgb(255 255 255 / 0.45) 0 3px,
    transparent 3px 7px
  );
}

.core-gantt__bar-content {
  position: relative;
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: calc(var(--spacing) * 2);
  min-width: 0;
  padding: 0 calc(var(--spacing) * 2);
  font-size: var(--text-xs);
}

.core-gantt__bar-label {
  min-width: 0;
  overflow: hidden;
  font-weight: var(--font-weight-medium);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.core-gantt__bar-caption {
  min-width: 0;
  overflow: hidden;
  opacity: 0.85;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.core-gantt__warning {
  position: relative;
  flex: none;
  margin-right: 4px;
  padding: 2px;
  border-radius: var(--radius-full);
  background: var(--color-warning);
  color: var(--color-on-primary);
}

.core-gantt__bar.is-narrow .core-gantt__warning {
  position: absolute;
  right: 0;
  margin: 0;
}

.core-gantt__point {
  position: absolute;
  top: 50%;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin: 0;
  padding: 0;
  border: 2px solid var(--color-surface);
  border-radius: var(--radius-full);
  background: var(--tone);
  color: var(--color-on-primary);
  cursor: pointer;
  transform: translate(-50%, -50%);
}

.core-gantt__point:focus-visible {
  outline: 2px solid var(--color-text);
  outline-offset: 1px;
}
</style>
