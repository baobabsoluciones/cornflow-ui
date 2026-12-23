<!--
  CoreCalendarMonth: the days of a month in weeks, to pick a day or a range (the date picker), or
  to glance at which days carry something (marks).
  - `v-model:month`: the month shown (`YYYY-MM`); the arrows of the header move it.
  - `selected`: the day picked (`YYYY-MM-DD`); `range`: `{ from, to }`, shaded between its ends.
    A click emits `pick` with the day.
  - `min` / `max` and `disabled(day)`: days that cannot be picked.
  - `marks`: a tone by day, shown as a dot under the number (a shift, a holiday, a warning).
  - `week-starts-on`: 1 Monday (default) to 0 Sunday.
  - The arrow keys move between days, Home / End to the ends of the week, Page Up / Page Down
    between months; Enter picks.
  <CoreCalendarMonth v-model:month="month" :selected="day" :marks="{ '2026-03-05': 'danger' }"
    @pick="day = $event" />
-->
<template>
  <div class="core-calendar-month">
    <header class="core-calendar-month__header">
      <CoreButton
        variant="icon"
        size="small"
        icon="mdi-chevron-left"
        :aria-label="t('dashboard.calendar.previousMonth')"
        @click="move(-1)"
      />
      <span
        class="core-calendar-month__title"
        aria-live="polite"
      >{{ formatMonth(month) }}</span>
      <CoreButton
        variant="icon"
        size="small"
        icon="mdi-chevron-right"
        :aria-label="t('dashboard.calendar.nextMonth')"
        @click="move(1)"
      />
    </header>
    <table
      class="core-calendar-month__grid"
      role="grid"
      :aria-label="formatMonth(month)"
      @keydown="onKey"
    >
      <thead>
        <tr>
          <th
            v-for="(name, index) in weekdayNames(weekStartsOn, 'narrow')"
            :key="index"
            scope="col"
            class="core-calendar-month__weekday"
          >
            {{ name }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="week in weeks"
          :key="week[0]"
        >
          <td
            v-for="day in week"
            :key="day"
            role="gridcell"
            :aria-selected="isPicked(day) || undefined"
          >
            <button
              type="button"
              class="core-calendar-month__day"
              :class="{
                'is-outside': !day.startsWith(month),
                'is-today': day === today,
                'is-picked': isPicked(day),
                'is-in-range': isInRange(day),
                'is-range-start': range?.from === day,
                'is-range-end': range?.to === day,
              }"
              :data-day="day"
              :tabindex="day === focusDay ? 0 : -1"
              :disabled="isDisabled(day)"
              :aria-label="formatTime(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })"
              :aria-current="day === today ? 'date' : undefined"
              @click="emit('pick', day)"
              @focus="focusDay = day"
            >
              {{ Number(day.slice(8)) }}
              <span
                v-if="marks[day]"
                class="core-calendar-month__mark"
                :class="`core-tone--${marks[day]}`"
                aria-hidden="true"
              />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import {
  addDays,
  addMonths,
  dayKey,
  formatMonth,
  formatTime,
  monthWeeks,
  startOfWeek,
  weekdayNames,
} from '@cornflow-ui/core/components/core/dashboard/timeModel'
import { i18n } from '@cornflow-ui/core/plugins/i18n'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreCalendarMonth' })

const props = withDefaults(
  defineProps<{
    month: string
    selected?: string | null
    range?: { from: string | null; to: string | null } | null
    min?: string
    max?: string
    disabled?: (day: string) => boolean
    marks?: Record<string, CoreTone>
    weekStartsOn?: number
  }>(),
  {
    selected: null,
    range: null,
    min: undefined,
    max: undefined,
    disabled: undefined,
    marks: () => ({}),
    weekStartsOn: 1,
  },
)

const emit = defineEmits<{ pick: [day: string]; 'update:month': [month: string] }>()

const t = (key: string) => i18n.global.t(key)

const today = dayKey(new Date())

const weeks = computed(() => monthWeeks(props.month, props.weekStartsOn))

const isDisabled = (day: string) =>
  Boolean((props.min && day < props.min) || (props.max && day > props.max) || props.disabled?.(day))

const isPicked = (day: string) =>
  day === props.selected || day === props.range?.from || day === props.range?.to

const isInRange = (day: string) =>
  Boolean(props.range?.from && props.range?.to && day > props.range.from && day < props.range.to)

/** The day that takes the keyboard: the one picked, today or the first of the month. */
const initialFocus = () => {
  const candidates = [props.selected, props.range?.from, today].filter(
    (day): day is string => Boolean(day && day.startsWith(props.month)),
  )
  return candidates[0] ?? `${props.month}-01`
}

const focusDay = ref(initialFocus())

watch(
  () => props.month,
  () => {
    if (!focusDay.value.startsWith(props.month)) focusDay.value = initialFocus()
  },
)

function move(months: number) {
  emit('update:month', addMonths(props.month, months))
}

async function focusOn(day: string, container: HTMLElement) {
  focusDay.value = day
  if (!day.startsWith(props.month)) emit('update:month', day.slice(0, 7))
  await nextTick()
  container.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)?.focus()
}

const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function onKey(event: KeyboardEvent) {
  const container = event.currentTarget as HTMLElement
  const current = focusDay.value
  let next: string | null = null
  if (event.key in KEY_STEPS) next = addDays(current, KEY_STEPS[event.key])
  else if (event.key === 'PageUp') next = `${addMonths(current.slice(0, 7), -1)}${current.slice(7)}`
  else if (event.key === 'PageDown') next = `${addMonths(current.slice(0, 7), 1)}${current.slice(7)}`
  else if (event.key === 'Home') next = startOfWeek(current, props.weekStartsOn)
  else if (event.key === 'End') next = addDays(startOfWeek(current, props.weekStartsOn), 6)
  if (!next) return
  event.preventDefault()
  // A day that does not exist in the next month (the 31st) falls back to its last day.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next) || dayKey(next) !== next) next = addDays(`${addMonths(next.slice(0, 7), 1)}-01`, -1)
  focusOn(next, container)
}
</script>

<style scoped>
.core-calendar-month {
  display: inline-flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  font-family: var(--font-sans);
  color: var(--color-text);
}

.core-calendar-month__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--spacing) * 2);
}

.core-calendar-month__title {
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  text-transform: capitalize;
}

.core-calendar-month__grid {
  border-collapse: separate;
  border-spacing: 0 2px;
}

.core-calendar-month__weekday {
  width: 36px;
  padding-bottom: calc(var(--spacing) * 1);
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-subtle);
  text-transform: uppercase;
}

.core-calendar-month__grid td {
  padding: 0;
}

.core-calendar-month__day {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 34px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  font: inherit;
  font-size: var(--text-md);
  color: inherit;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.core-calendar-month__day:hover:not(:disabled) {
  background: var(--color-surface-hover);
}

.core-calendar-month__day:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.core-calendar-month__day.is-outside {
  color: var(--color-text-subtle);
}

.core-calendar-month__day.is-today {
  font-weight: var(--font-weight-bold);
  color: var(--color-primary);
}

.core-calendar-month__day.is-in-range {
  border-radius: 0;
  background: var(--color-primary-subtle);
}

.core-calendar-month__day.is-range-start {
  border-radius: var(--radius-md) 0 0 var(--radius-md);
}

.core-calendar-month__day.is-range-end {
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
}

.core-calendar-month__day.is-range-start.is-range-end {
  border-radius: var(--radius-md);
}

.core-calendar-month__day.is-picked,
.core-calendar-month__day.is-picked:hover {
  background: var(--color-primary);
  color: var(--color-on-primary);
}

.core-calendar-month__day:disabled {
  color: var(--color-text-subtle);
  opacity: 0.45;
  cursor: default;
}

.core-calendar-month__mark {
  position: absolute;
  bottom: 4px;
  left: 50%;
  width: 4px;
  height: 4px;
  border-radius: var(--radius-full);
  background: var(--tone);
  transform: translateX(-50%);
}

.core-calendar-month__day.is-picked .core-calendar-month__mark {
  background: var(--color-on-primary);
}
</style>
