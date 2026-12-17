<!--
  CoreCalendar: what happens on which day, by month or by week (shifts, deliveries, maintenance,
  holidays).

  - `events`: `{ id, title, start, end?, tone?, color?, allDay?, detail? }`. `start` / `end` are a
    day (`YYYY-MM-DD`, the end day included) or a moment (ISO text, Date or epoch ms, the end
    excluded). An event of whole days, or one that spans more than one day, is a bar across its
    days; the others show at their time.
  - `v-model:view`: `month` or `week` (`views` limits the switch). `v-model:date`: a day of the
    period shown; the arrows and Today move it.
  - `v-model:selected`: the id of the event picked; a click also emits `select` with the event.
  - Month: up to `max-lanes` events a day, then "+n more", which opens that week. A click on a
    day number emits `pick-day`.
  - Week: whole-day events in a band on top, the rest on the hours from `day-start` to `day-end`;
    events at the same time sit side by side.
  - Slot `event` (`{ event }`): the content of each event.

  <CoreCalendar v-model:date="day" v-model:selected="picked" :events="shifts" />
-->
<template>
  <section
    class="core-calendar"
    :class="`core-calendar--${view}`"
  >
    <header class="core-calendar__toolbar">
      <div class="core-calendar__nav">
        <CoreButton
          variant="icon"
          size="small"
          icon="mdi-chevron-left"
          :aria-label="t('dashboard.calendar.previous')"
          @click="move(-1)"
        />
        <CoreButton
          variant="icon"
          size="small"
          icon="mdi-chevron-right"
          :aria-label="t('dashboard.calendar.next')"
          @click="move(1)"
        />
        <CoreButton
          variant="outlined"
          size="small"
          :text="t('dashboard.calendar.today')"
          @click="date = today"
        />
        <h3
          class="core-calendar__title"
          aria-live="polite"
        >
          {{ title || periodLabel }}
        </h3>
      </div>
      <span
        v-if="title"
        class="core-calendar__period"
      >{{ periodLabel }}</span>
      <CoreSegmentedControl
        v-if="views.length > 1"
        v-model="view"
        size="small"
        variant="soft"
        :options="views.map((key) => ({ value: key, label: t(`dashboard.calendar.${key}`) }))"
      />
    </header>

    <div
      class="core-calendar__weekdays"
      :class="{ 'has-gutter': view === 'week' }"
      aria-hidden="true"
    >
      <span
        v-for="(day, index) in headerDays"
        :key="index"
        class="core-calendar__weekday"
        :class="{ 'is-today': day === today }"
      >
        <template v-if="view === 'week'">
          {{ weekdayNames(weekStartsOn)[index] }}
          <strong>{{ Number(day.slice(8)) }}</strong>
        </template>
        <template v-else>{{ weekdayNames(weekStartsOn)[index] }}</template>
      </span>
    </div>

    <!-- Month -->
    <div
      v-if="view === 'month'"
      class="core-calendar__month"
    >
      <div
        v-for="week in monthRows"
        :key="week.days[0]"
        class="core-calendar__week"
        :style="{ gridTemplateRows: `28px repeat(${week.shownLanes}, 24px) minmax(20px, 1fr)` }"
      >
        <div
          v-for="(day, index) in week.days"
          :key="day"
          class="core-calendar__day"
          :class="{
            'is-outside': !day.startsWith(currentMonth),
            'is-today': day === today,
            'is-weekend': isWeekend(day),
          }"
          :style="{ gridColumn: index + 1 }"
        />
        <button
          v-for="(day, index) in week.days"
          :key="`n-${day}`"
          type="button"
          class="core-calendar__day-number"
          :class="{ 'is-today': day === today, 'is-outside': !day.startsWith(currentMonth) }"
          :style="{ gridColumn: index + 1 }"
          :aria-label="formatTime(day, { weekday: 'long', day: 'numeric', month: 'long' })"
          @click="emit('pick-day', day)"
        >
          {{ Number(day.slice(8)) }}
        </button>
        <button
          v-for="piece in week.pieces"
          :key="`${piece.item.event.id}-${week.days[0]}`"
          type="button"
          class="core-calendar__event"
          :class="[
            `core-tone--${piece.item.tone}`,
            piece.item.allDay ? 'is-bar' : 'is-timed',
            {
              'is-selected': piece.item.event.id === selected,
              'is-cut-start': piece.cutStart,
              'is-cut-end': piece.cutEnd,
            },
          ]"
          :style="{
            gridColumn: `${piece.from + 1} / span ${piece.span}`,
            gridRow: piece.lane + 2,
            ...colorStyle(piece.item),
          }"
          :aria-label="describe(piece.item)"
          :aria-pressed="piece.item.event.id === selected"
          @click="choose(piece.item)"
        >
          <slot
            name="event"
            :event="piece.item.event"
          >
            <span
              v-if="!piece.item.allDay"
              class="core-calendar__event-dot"
              aria-hidden="true"
            />
            <span
              v-if="!piece.item.allDay"
              class="core-calendar__event-time"
            >{{ clock(piece.item.startMs) }}</span>
            <span class="core-calendar__event-title">{{ piece.item.event.title }}</span>
          </slot>
        </button>
        <template
          v-for="(hidden, index) in week.hidden"
          :key="`m-${index}`"
        >
          <button
            v-if="hidden"
            type="button"
            class="core-calendar__more"
            :style="{ gridColumn: index + 1, gridRow: week.shownLanes + 2 }"
            @click="openWeek(week.days[index])"
          >
            {{ t('dashboard.calendar.more', { count: hidden }) }}
          </button>
        </template>
      </div>
    </div>

    <!-- Week -->
    <div
      v-else
      class="core-calendar__week-view"
    >
      <div
        v-if="weekBand.lanes"
        class="core-calendar__band"
        :style="{ gridTemplateRows: `repeat(${weekBand.lanes}, 24px)` }"
      >
        <span class="core-calendar__band-label">{{ t('dashboard.calendar.allDay') }}</span>
        <button
          v-for="piece in weekBand.pieces"
          :key="piece.item.event.id"
          type="button"
          class="core-calendar__event is-bar"
          :class="[
            `core-tone--${piece.item.tone}`,
            {
              'is-selected': piece.item.event.id === selected,
              'is-cut-start': piece.cutStart,
              'is-cut-end': piece.cutEnd,
            },
          ]"
          :style="{
            gridColumn: `${piece.from + 2} / span ${piece.span}`,
            gridRow: piece.lane + 1,
            ...colorStyle(piece.item),
          }"
          :aria-label="describe(piece.item)"
          :aria-pressed="piece.item.event.id === selected"
          @click="choose(piece.item)"
        >
          <slot
            name="event"
            :event="piece.item.event"
          >
            <span class="core-calendar__event-title">{{ piece.item.event.title }}</span>
          </slot>
        </button>
      </div>
      <div
        class="core-calendar__hours"
        :style="{ height: `${(dayEnd - dayStart) * hourHeight}px` }"
      >
        <div class="core-calendar__gutter">
          <span
            v-for="hour in hours"
            :key="hour"
            class="core-calendar__hour-label"
            :style="{ top: `${(hour - dayStart) * hourHeight}px` }"
          >{{ hourLabel(hour) }}</span>
        </div>
        <div
          v-for="column in weekColumns"
          :key="column.day"
          class="core-calendar__column"
          :class="{ 'is-today': column.day === today, 'is-weekend': isWeekend(column.day) }"
          :style="{ backgroundSize: `100% ${hourHeight}px` }"
        >
          <button
            v-for="entry in column.entries"
            :key="entry.item.event.id"
            type="button"
            class="core-calendar__event is-block"
            :class="[`core-tone--${entry.item.tone}`, { 'is-selected': entry.item.event.id === selected }]"
            :style="{
              top: `${entry.top}px`,
              height: `${entry.height}px`,
              left: `calc(${entry.left}% + 2px)`,
              width: `calc(${entry.width}% - 4px)`,
              ...colorStyle(entry.item),
            }"
            :aria-label="describe(entry.item)"
            :aria-pressed="entry.item.event.id === selected"
            @click="choose(entry.item)"
          >
            <slot
              name="event"
              :event="entry.item.event"
            >
              <span class="core-calendar__event-title">{{ entry.item.event.title }}</span>
              <span class="core-calendar__event-time">{{ clock(entry.item.startMs) }}–{{ clock(entry.item.endMs) }}</span>
            </slot>
          </button>
          <span
            v-if="column.day === today && nowTop !== null"
            class="core-calendar__now"
            :style="{ top: `${nowTop}px` }"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreSegmentedControl from '@cornflow-ui/core/components/core/CoreSegmentedControl.vue'
import {
  HOUR,
  addDays,
  addMonths,
  assignLanes,
  dayKey,
  daySpan,
  daysBetween,
  formatDayRange,
  formatMonth,
  formatTime,
  isDayOnly,
  monthWeeks,
  startOfWeek,
  toTime,
  weekday,
  weekdayNames,
  type CoreTimeValue,
} from '@cornflow-ui/core/components/core/dashboard/timeModel'
import { i18n } from '@cornflow-ui/core/plugins/i18n'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreCalendar' })

export interface CoreCalendarEvent {
  id: string | number
  title: string
  start: CoreTimeValue
  end?: CoreTimeValue | null
  tone?: CoreTone
  /** Any CSS colour; wins over `tone`. */
  color?: string
  /** Shown as a whole-day bar even when it has times. */
  allDay?: boolean
  /** Read by assistive technology after the title and the time. */
  detail?: string
}

export type CoreCalendarView = 'month' | 'week'

const props = withDefaults(
  defineProps<{
    events?: CoreCalendarEvent[]
    views?: CoreCalendarView[]
    title?: string
    weekStartsOn?: number
    maxLanes?: number
    dayStart?: number
    dayEnd?: number
    hourHeight?: number
  }>(),
  {
    events: () => [],
    views: () => ['month', 'week'],
    title: undefined,
    weekStartsOn: 1,
    maxLanes: 3,
    dayStart: 7,
    dayEnd: 21,
    hourHeight: 40,
  },
)

const today = dayKey(new Date())

const view = defineModel<CoreCalendarView>('view', { default: 'month' })
const date = defineModel<string>('date', { default: () => dayKey(new Date()) })
const selected = defineModel<string | number | null>('selected', { default: null })

const emit = defineEmits<{ select: [event: CoreCalendarEvent]; 'pick-day': [day: string] }>()

const t = (key: string, values?: Record<string, unknown>) =>
  values ? i18n.global.t(key, values) : i18n.global.t(key)

/** An event read once: its days, its moments and how it is drawn. */
interface Item {
  event: CoreCalendarEvent
  first: string
  last: string
  startMs: number
  endMs: number
  allDay: boolean
  tone: CoreTone
}

const items = computed<Item[]>(() =>
  props.events.flatMap((event) => {
    const startMs = toTime(event.start)
    if (Number.isNaN(startMs)) return []
    const [first, last] = daySpan(event.start, event.end)
    const endMs = event.end === undefined || event.end === null ? startMs : toTime(event.end)
    return [
      {
        event,
        first,
        last,
        startMs,
        endMs: Number.isNaN(endMs) ? startMs : Math.max(endMs, startMs),
        allDay: event.allDay ?? (isDayOnly(event.start) || first !== last),
        tone: event.tone ?? 'primary',
      },
    ]
  }),
)

const currentMonth = computed(() => date.value.slice(0, 7))
const weekStart = computed(() => startOfWeek(date.value, props.weekStartsOn))
const weekDays = computed(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart.value, index)))

const headerDays = computed(() =>
  view.value === 'week' ? weekDays.value : monthWeeks(currentMonth.value, props.weekStartsOn)[0],
)

const periodLabel = computed(() => {
  if (view.value === 'month') return formatMonth(currentMonth.value)
  return formatDayRange(weekDays.value[0], weekDays.value[6])
})

const isWeekend = (day: string) => [0, 6].includes(weekday(day))

/** A piece of a bar inside one row of seven days. */
interface Piece {
  item: Item
  from: number
  span: number
  lane: number
  cutStart: boolean
  cutEnd: boolean
}

/** The bars of the items that touch the seven days from `first`, each in its lane. */
function piecesOfWeek(first: string, onlyAllDay: boolean): { pieces: Piece[]; lanes: number[]; count: number } {
  const last = addDays(first, 6)
  const touching = items.value
    .filter((item) => item.first <= last && item.last >= first && (!onlyAllDay || item.allDay))
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startMs - b.startMs)
  const spans = touching.map((item) => {
    const from = Math.max(0, daysBetween(first, item.first))
    const to = Math.min(6, daysBetween(first, item.last))
    return { start: from, end: to + 1 }
  })
  // Whole-day bars first, so they keep the upper lanes.
  const { lanes, count } = assignLanes(spans.map((span, index) => ({ ...span, start: span.start + index / 1000 })))
  const pieces = touching.map((item, index) => ({
    item,
    from: spans[index].start,
    span: spans[index].end - spans[index].start,
    lane: lanes[index],
    cutStart: item.first < first,
    cutEnd: item.last > last,
  }))
  return { pieces, lanes, count }
}

const monthRows = computed(() =>
  monthWeeks(currentMonth.value, props.weekStartsOn).map((days) => {
    const { pieces, count } = piecesOfWeek(days[0], false)
    const overflow = count > props.maxLanes
    const shownLanes = Math.min(count, props.maxLanes)
    const hidden = days.map(
      (_, index) =>
        pieces.filter((piece) => piece.lane >= shownLanes && piece.from <= index && piece.from + piece.span > index)
          .length,
    )
    return {
      days,
      shownLanes,
      pieces: overflow ? pieces.filter((piece) => piece.lane < shownLanes) : pieces,
      hidden,
    }
  }),
)

const weekBand = computed(() => {
  const { pieces, count } = piecesOfWeek(weekStart.value, true)
  return { pieces, lanes: count }
})

const hours = computed(() =>
  Array.from({ length: props.dayEnd - props.dayStart }, (_, index) => props.dayStart + index),
)

const MIN_BLOCK = 22

const weekColumns = computed(() =>
  weekDays.value.map((day) => {
    const dayStartMs = toTime(day)
    const timed = items.value
      .filter((item) => !item.allDay && item.first === day)
      .sort((a, b) => a.startMs - b.startMs)
    const spans = timed.map((item) => ({
      start: item.startMs,
      end: Math.max(item.endMs, item.startMs + (MIN_BLOCK / props.hourHeight) * HOUR),
    }))
    // Events that overlap, one with the next, share the width between them; the rest keep it whole.
    const lanes: number[] = []
    const counts: number[] = []
    let cluster: number[] = []
    let clusterEnd = -Infinity
    const closeCluster = () => {
      const { lanes: clusterLanes, count } = assignLanes(cluster.map((index) => spans[index]))
      cluster.forEach((index, position) => {
        lanes[index] = clusterLanes[position]
        counts[index] = count
      })
    }
    spans.forEach((span, index) => {
      if (span.start >= clusterEnd && cluster.length) {
        closeCluster()
        cluster = []
      }
      cluster.push(index)
      clusterEnd = Math.max(clusterEnd, span.end)
    })
    if (cluster.length) closeCluster()
    const height = (props.dayEnd - props.dayStart) * props.hourHeight
    const offset = (ms: number) =>
      Math.min(height, Math.max(0, ((ms - dayStartMs) / HOUR - props.dayStart) * props.hourHeight))
    const entries = timed.map((item, index) => {
      const top = offset(spans[index].start)
      return {
        item,
        top,
        height: Math.max(MIN_BLOCK, offset(spans[index].end) - top),
        left: (lanes[index] / counts[index]) * 100,
        width: 100 / counts[index],
      }
    })
    return { day, entries }
  }),
)

const nowTop = computed(() => {
  const now = Date.now()
  const offset = ((now - toTime(today)) / HOUR - props.dayStart) * props.hourHeight
  return offset < 0 || offset > (props.dayEnd - props.dayStart) * props.hourHeight ? null : offset
})

const clock = (ms: number) => formatTime(ms, { hour: 'numeric', minute: '2-digit' })

const hourLabel = (hour: number) => formatTime(new Date(2026, 0, 1, hour), { hour: 'numeric', minute: '2-digit' })

function describe(item: Item) {
  const days =
    item.first === item.last
      ? formatTime(item.first, { weekday: 'long', day: 'numeric', month: 'long' })
      : `${formatTime(item.first, { day: 'numeric', month: 'long' })} – ${formatTime(item.last, { day: 'numeric', month: 'long' })}`
  const time = item.allDay ? '' : `, ${clock(item.startMs)}–${clock(item.endMs)}`
  return [`${item.event.title}, ${days}${time}`, item.event.detail].filter(Boolean).join('. ')
}

const colorStyle = (item: Item) => (item.event.color ? { '--tone': item.event.color } : {})

function choose(item: Item) {
  selected.value = item.event.id
  emit('select', item.event)
}

function move(step: number) {
  date.value =
    view.value === 'month' ? `${addMonths(currentMonth.value, step)}-01` : addDays(date.value, step * 7)
}

function openWeek(day: string) {
  date.value = day
  if (props.views.includes('week')) view.value = 'week'
  else emit('pick-day', day)
}
</script>

<style scoped>
.core-calendar {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-family: var(--font-sans);
  color: var(--color-text);
}

.core-calendar__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--spacing) * 3);
  padding-bottom: calc(var(--spacing) * 3);
}

.core-calendar__nav {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1);
}

.core-calendar__title {
  margin: 0 0 0 calc(var(--spacing) * 2);
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  text-transform: capitalize;
}

.core-calendar__period {
  margin-right: auto;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  text-transform: capitalize;
}

.core-calendar__weekdays {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  border-bottom: 1px solid var(--color-border);
}

.core-calendar__weekdays.has-gutter {
  grid-template-columns: 64px repeat(7, minmax(0, 1fr));
}

.core-calendar__weekdays.has-gutter::before {
  content: '';
}

.core-calendar__weekday {
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2);
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-subtle);
  text-transform: uppercase;
}

.core-calendar__weekday strong {
  margin-left: calc(var(--spacing) * 1);
  font-size: var(--text-md);
  color: var(--color-text);
}

.core-calendar__weekday.is-today strong {
  color: var(--color-primary);
}

/* Month */

.core-calendar__month {
  display: flex;
  flex-direction: column;
}

.core-calendar__week {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  row-gap: 2px;
  min-height: 104px;
}

.core-calendar__day {
  grid-row: 1 / -1;
  border-right: 1px solid var(--color-border);
  border-bottom: 1px solid var(--color-border);
}

.core-calendar__day:nth-child(7n) {
  border-right: 0;
}

.core-calendar__day.is-weekend {
  background: var(--color-surface-muted);
}

.core-calendar__day.is-outside {
  background: color-mix(in srgb, var(--color-surface-muted) 60%, transparent);
}

.core-calendar__day.is-today {
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
}

.core-calendar__day-number {
  grid-row: 1;
  justify-self: start;
  align-self: start;
  min-width: 24px;
  height: 24px;
  margin: 3px 4px 0;
  padding: 0 calc(var(--spacing) * 1.5);
  border: 0;
  border-radius: var(--radius-full);
  background: none;
  font: inherit;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
  cursor: pointer;
}

.core-calendar__day-number:hover {
  background: var(--color-surface-hover);
}

.core-calendar__day-number:focus-visible {
  outline: 2px solid var(--color-primary);
}

.core-calendar__day-number.is-outside {
  color: var(--color-text-subtle);
}

.core-calendar__day-number.is-today {
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-weight: var(--font-weight-medium);
}

.core-calendar__event {
  position: relative;
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  min-width: 0;
  margin: 0 4px;
  padding: 0 calc(var(--spacing) * 2);
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: var(--text-xs);
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
}

.core-calendar__event:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.core-calendar__event.is-bar,
.core-calendar__event.is-block {
  border-left: 3px solid var(--tone);
  background: color-mix(in srgb, var(--tone) 16%, var(--color-surface));
  font-weight: var(--font-weight-medium);
}

.core-calendar__event.is-bar.is-cut-start {
  margin-left: 0;
  border-left-width: 0;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.core-calendar__event.is-bar.is-cut-end {
  margin-right: 0;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.core-calendar__event.is-timed:hover,
.core-calendar__event.is-bar:hover,
.core-calendar__event.is-block:hover {
  background: color-mix(in srgb, var(--tone) 26%, var(--color-surface));
}

.core-calendar__event.is-selected {
  background: var(--tone);
  color: var(--color-on-primary);
}

.core-calendar__event.is-selected:hover {
  background: var(--tone);
}

.core-calendar__event-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: var(--radius-full);
  background: var(--tone);
}

.core-calendar__event.is-selected .core-calendar__event-dot {
  background: var(--color-on-primary);
}

.core-calendar__event-time {
  flex: none;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

.core-calendar__event.is-selected .core-calendar__event-time {
  color: inherit;
}

.core-calendar__event-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.core-calendar__more {
  justify-self: start;
  align-self: start;
  margin: 0 4px;
  padding: 0 calc(var(--spacing) * 2);
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
  cursor: pointer;
}

.core-calendar__more:hover,
.core-calendar__more:focus-visible {
  outline: none;
  background: var(--color-surface-hover);
  color: var(--color-text);
}

/* Week */

.core-calendar__band {
  display: grid;
  grid-template-columns: 64px repeat(7, minmax(0, 1fr));
  row-gap: 2px;
  padding: 4px 0;
  border-bottom: 1px solid var(--color-border);
}

.core-calendar__band-label {
  grid-column: 1;
  grid-row: 1;
  align-self: center;
  padding-right: calc(var(--spacing) * 2);
  font-size: var(--text-xs);
  color: var(--color-text-subtle);
  text-align: right;
}

.core-calendar__hours {
  position: relative;
  display: grid;
  grid-template-columns: 64px repeat(7, minmax(0, 1fr));
  box-sizing: content-box;
  padding-top: 8px;
}

.core-calendar__gutter {
  position: relative;
}

.core-calendar__hour-label {
  position: absolute;
  white-space: nowrap;
  right: calc(var(--spacing) * 2);
  font-size: var(--text-xs);
  color: var(--color-text-subtle);
  font-variant-numeric: tabular-nums;
  transform: translateY(-50%);
}

.core-calendar__column {
  position: relative;
  border-left: 1px solid var(--color-border);
  background-image: linear-gradient(to bottom, var(--color-border) 1px, transparent 1px);
}

.core-calendar__column.is-weekend {
  background-color: var(--color-surface-muted);
}

.core-calendar__column.is-today {
  background-color: color-mix(in srgb, var(--color-primary) 5%, transparent);
}

.core-calendar__event.is-block {
  position: absolute;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 0;
  margin: 0;
  padding: 2px calc(var(--spacing) * 1.5);
}

.core-calendar__event.is-block .core-calendar__event-title {
  width: 100%;
}

.core-calendar__now {
  position: absolute;
  right: 0;
  left: 0;
  height: 2px;
  background: var(--color-danger);
  pointer-events: none;
}

.core-calendar__now::before {
  content: '';
  position: absolute;
  top: -3px;
  left: -4px;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-danger);
}
</style>
