<template>
  <div class="catalog-section">
    <h1 class="catalog-section__title">Calendar and Gantt</h1>
    <p class="catalog-section__lead">
      Days and plans in time: pick a day or a period, see what falls on each day, and lay a plan on
      a timeline. The data is built around today, so the line of now and today's marks show.
    </p>

    <CatalogBlock
      name="CoreDatePicker · CoreCalendarMonth"
      api="CoreDatePicker: v-model (YYYY-MM-DD | { from, to }) · range · presets ({ label, value }[]) · min · max · disabledDay · marks · weekStartsOn · clearable · placeholder · size · invalid — CoreCalendarMonth: v-model:month · selected · range · min · max · disabled · marks → pick"
      note="In a range the first click sets the start and the second the end. Arrows, Home/End and Page Up/Down move through the days."
    >
      <div class="samples samples--row">
        <div class="sample">
          <span class="sample__label">Day</span>
          <CoreDatePicker
            v-model="day"
            clearable
            :max="addDays(today, 60)"
          />
          <code>{{ day }}</code>
        </div>
        <div class="sample">
          <span class="sample__label">Period, with presets</span>
          <CoreDatePicker
            v-model="period"
            range
            clearable
            :presets="presets"
          />
          <code>{{ JSON.stringify(period) }}</code>
        </div>
        <div class="sample">
          <span class="sample__label">Small, weekends off</span>
          <CoreDatePicker
            v-model="workday"
            size="small"
            :disabled-day="isWeekend"
          />
        </div>
        <div class="sample">
          <span class="sample__label">Month with marks</span>
          <div class="month-frame">
            <CoreCalendarMonth
              v-model:month="month"
              :selected="markedDay"
              :marks="marks"
              @pick="markedDay = $event"
            />
          </div>
        </div>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="CoreCalendar"
      api="events ({ id, title, start, end?, tone?, color?, allDay?, detail? }[]) · v-model:view (month | week) · v-model:date · v-model:selected · views · title · weekStartsOn · maxLanes · dayStart · dayEnd · hourHeight · slot event → select · pick-day"
      note="Whole days and events over several days are bars; the rest show at their time. '+n more' opens the week of that day."
    >
      <div class="samples">
        <CoreCard flush>
          <div class="calendar-frame">
            <CoreCalendar
              v-model:view="calendarView"
              v-model:date="calendarDate"
              v-model:selected="pickedEvent"
              :events="events"
            />
          </div>
        </CoreCard>
        <p class="summary">
          {{ pickedEvent ? `Picked: ${events.find((event) => event.id === pickedEvent)?.title}` : 'Pick an event' }}
        </p>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="CoreGantt"
      api="rows ({ id, label, caption?, group? }[]) · bars ({ id, row, start, end, label?, caption?, tone?, color?, progress?, segments?, warning? }[]) · points · markers · ranges · start · end · v-model:scale · scales · v-model:selected · title · rowsTitle · labelWidth · laneHeight · maxHeight · showNow · slots row, bar → select · select-point · scrollToTime()"
      note="The scale follows the window unless one is picked. Overlapping jobs of a machine sit one under the other; hatched parts are set-ups, the dot is a quality check."
    >
      <div class="samples">
        <CoreCard flush>
          <div class="gantt-frame">
            <CoreGantt
              v-model:scale="scale"
              v-model:selected="pickedJob"
              title="Production plan"
              rows-title="Machine"
              :scales="['hour', 'day', 'week']"
              :rows="machines"
              :bars="jobs"
              :points="checks"
              :markers="[{ at: cutOff, label: 'Cut-off', tone: 'warning' }]"
              :ranges="[{ from: stopFrom, to: stopTo, label: 'Planned stop', tone: 'neutral' }]"
              :start="windowStart"
              :end="windowEnd"
              :max-height="420"
              @select-point="pickedCheck = $event.label ?? ''"
            />
          </div>
        </CoreCard>
        <p class="summary">
          {{ pickedJob ? `Picked: ${jobs.find((job) => job.id === pickedJob)?.label}` : 'Pick a job' }}
          <template v-if="pickedCheck">· {{ pickedCheck }}</template>
        </p>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="CoreGantt (many rows, by day)"
      api="Only the rows in view are drawn; groups fold."
    >
      <div class="samples">
        <CoreGantt
          rows-title="Vehicle"
          :rows="vehicles"
          :bars="trips"
          :start="addDays(today, -3)"
          :end="addDays(today, 11)"
          :label-width="160"
          :max-height="360"
        />
      </div>
    </CatalogBlock>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import CatalogBlock from '../CatalogBlock.vue'
import CoreCard from '@cornflow-ui/core/components/core/CoreCard.vue'
import CoreCalendar, { type CoreCalendarEvent } from '@cornflow-ui/core/components/core/dashboard/CoreCalendar.vue'
import CoreCalendarMonth from '@cornflow-ui/core/components/core/dashboard/CoreCalendarMonth.vue'
import CoreDatePicker, { type CoreDayRange } from '@cornflow-ui/core/components/core/dashboard/CoreDatePicker.vue'
import CoreGantt, {
  type CoreGanttBar,
  type CoreGanttPoint,
  type CoreGanttRow,
} from '@cornflow-ui/core/components/core/dashboard/CoreGantt.vue'
import {
  HOUR,
  addDays,
  dayKey,
  startOfWeek,
  toTime,
  weekday,
  type CoreGanttScale,
} from '@cornflow-ui/core/components/core/dashboard/timeModel'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

const today = dayKey(new Date())
const monday = startOfWeek(today)

/* Date pickers */

const day = ref<string | null>(today)
const period = ref<CoreDayRange>({ from: addDays(today, -6), to: today })
const workday = ref<string | null>(null)
const month = ref(today.slice(0, 7))
const markedDay = ref<string | null>(null)

const presets = [
  { label: 'Today', value: { from: today, to: today } },
  { label: 'Last 7 days', value: { from: addDays(today, -6), to: today } },
  { label: 'This week', value: { from: monday, to: addDays(monday, 6) } },
  { label: 'Last 30 days', value: { from: addDays(today, -29), to: today } },
]

const isWeekend = (value: string) => [0, 6].includes(weekday(value))

const marks: Record<string, CoreTone> = {
  [addDays(today, -4)]: 'success',
  [addDays(today, -1)]: 'success',
  [addDays(today, 2)]: 'warning',
  [addDays(today, 5)]: 'danger',
  [addDays(today, 9)]: 'info',
}

/* Calendar */

const calendarView = ref<'month' | 'week'>('month')
const calendarDate = ref(today)
const pickedEvent = ref<string | number | null>(null)

const at = (dayOffset: number, hour: number, minute = 0) =>
  new Date(toTime(addDays(today, dayOffset)) + hour * HOUR + minute * 60_000)

const events: CoreCalendarEvent[] = [
  { id: 'audit', title: 'Supplier audit', start: addDays(monday, 1), end: addDays(monday, 3), tone: 'info' },
  { id: 'holiday', title: 'Bank holiday', start: addDays(monday, 10), tone: 'neutral' },
  { id: 'peak', title: 'Seasonal peak', start: addDays(monday, -5), end: addDays(monday, 4), tone: 'warning' },
  { id: 'service', title: 'Oven service', start: at(0, 9), end: at(0, 12), tone: 'danger', detail: 'Line 2 stopped' },
  { id: 'review', title: 'Plan review', start: at(0, 13), end: at(0, 14), tone: 'primary' },
  { id: 'training', title: 'Safety training', start: at(0, 13, 30), end: at(0, 15), tone: 'success' },
  { id: 'delivery-1', title: 'Steel delivery', start: at(1, 8), end: at(1, 9) },
  { id: 'delivery-2', title: 'Packaging delivery', start: at(2, 10), end: at(2, 11) },
  { id: 'delivery-3', title: 'Resin delivery', start: at(2, 15), end: at(2, 16) },
  { id: 'meeting', title: 'Capacity meeting', start: at(2, 11, 30), end: at(2, 12, 30), tone: 'info' },
  { id: 'shift', title: 'Night shift cover', start: at(4, 20), end: at(5, 6), tone: 'success' },
  { id: 'inventory', title: 'Stock count', start: addDays(monday, 18), end: addDays(monday, 19), tone: 'warning' },
]

/* Gantt */

const scale = ref<CoreGanttScale | undefined>(undefined)
const pickedJob = ref<string | number | null>(null)
const pickedCheck = ref('')

const windowStart = at(-1, 6)
const windowEnd = at(2, 6)
const cutOff = at(1, 14)
const stopFrom = at(0, 22)
const stopTo = at(1, 2)

const machines: CoreGanttRow[] = [
  { id: 'press-1', label: 'Press 1', caption: '450 t', group: 'Forming' },
  { id: 'press-2', label: 'Press 2', caption: '250 t', group: 'Forming' },
  { id: 'lathe', label: 'Lathe', caption: 'CNC', group: 'Machining' },
  { id: 'mill', label: 'Mill', caption: '5 axes', group: 'Machining' },
  { id: 'oven', label: 'Oven', caption: 'Heat treatment', group: 'Finishing' },
  { id: 'paint', label: 'Paint line', group: 'Finishing' },
]

const job = (
  id: string,
  row: string,
  from: Date,
  hours: number,
  label: string,
  extra: Partial<CoreGanttBar> = {},
): CoreGanttBar => ({ id, row, start: from, end: new Date(from.getTime() + hours * HOUR), label, ...extra })

const jobs: CoreGanttBar[] = [
  job('j1', 'press-1', at(-1, 7), 9, 'Brackets', { caption: 'Order 1042', progress: 100, tone: 'success' }),
  job('j2', 'press-1', at(-1, 17), 14, 'Housings', {
    caption: 'Order 1047',
    progress: 70,
    segments: [{ start: at(-1, 17), end: at(-1, 19) }],
  }),
  job('j3', 'press-1', at(0, 9), 10, 'Covers', { caption: 'Order 1051' }),
  job('j4', 'press-1', at(0, 15), 6, 'Rush: clips', { tone: 'warning', warning: 'Overlaps the covers' }),
  job('j5', 'press-2', at(-1, 9), 20, 'Panels', { caption: 'Order 1039', progress: 100, tone: 'success' }),
  job('j6', 'press-2', at(0, 8), 30, 'Frames', {
    caption: 'Order 1050',
    progress: 25,
    segments: [{ start: at(0, 8), end: at(0, 10) }, { start: at(0, 22), end: at(1, 2), tone: 'neutral' }],
  }),
  job('j7', 'lathe', at(-1, 6), 12, 'Shafts', { progress: 100, tone: 'success' }),
  job('j8', 'lathe', at(0, 6), 16, 'Pins', { progress: 55 }),
  job('j9', 'lathe', at(1, 6), 3, 'Bushes'),
  job('j10', 'mill', at(-1, 12), 26, 'Moulds', { caption: 'Tooling', tone: 'info', progress: 90 }),
  job('j11', 'mill', at(1, 8), 14, 'Plates', { tone: 'info' }),
  job('j12', 'oven', at(0, 4), 8, 'Batch A', { tone: 'danger', warning: 'Over the temperature limit' }),
  job('j13', 'oven', at(0, 14), 8, 'Batch B', { tone: 'danger' }),
  job('j14', 'oven', at(1, 6), 8, 'Batch C', { tone: 'danger' }),
  job('j15', 'paint', at(1, 0), 18, 'Housings', { tone: 'neutral' }),
]

const checks: CoreGanttPoint[] = [
  { id: 'c1', row: 'press-1', at: at(0, 7), label: 'Quality check', icon: 'mdi-check', tone: 'success' },
  { id: 'c2', row: 'oven', at: at(0, 12), label: 'Temperature alarm', icon: 'mdi-thermometer', tone: 'danger' },
  { id: 'c3', row: 'mill', at: at(1, 4), label: 'Tool change', icon: 'mdi-wrench', tone: 'info' },
]

const vehicles: CoreGanttRow[] = Array.from({ length: 40 }, (_, index) => ({
  id: `v${index + 1}`,
  label: `Truck ${String(index + 1).padStart(2, '0')}`,
  caption: index % 3 === 0 ? 'Refrigerated' : 'Dry',
  group: index < 20 ? 'North depot' : 'South depot',
}))

const TRIP_TONES: CoreTone[] = ['primary', 'info', 'success', 'warning']

const trips: CoreGanttBar[] = vehicles.flatMap((vehicle, index) =>
  Array.from({ length: 4 }, (_, trip) => {
    const startDay = -3 + trip * 3 + (index % 3)
    const from = at(startDay, 6 + (index % 5) * 2)
    return {
      id: `${vehicle.id}-${trip}`,
      row: vehicle.id,
      start: from,
      end: new Date(from.getTime() + (20 + ((index * 7 + trip * 11) % 30)) * HOUR),
      label: `Route ${(index * 4 + trip) % 23 + 1}`,
      tone: TRIP_TONES[(index + trip) % TRIP_TONES.length],
    }
  }),
)
</script>

<style scoped>
.catalog-section__lead {
  margin: 0;
  color: var(--color-text-muted);
}

.samples {
  display: flex;
  flex: 1 1 100%;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
}

.samples--row {
  flex-flow: row wrap;
  align-items: flex-start;
  gap: calc(var(--spacing) * 6);
}

.sample {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
}

.sample__label {
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-subtle);
  text-transform: uppercase;
}

.sample code {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.month-frame {
  padding: calc(var(--spacing) * 3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.calendar-frame,
.gantt-frame {
  padding: calc(var(--spacing) * 4);
}

.summary {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
