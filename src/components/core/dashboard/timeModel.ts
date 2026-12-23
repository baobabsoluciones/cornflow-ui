/**
 * Days and times for the calendar, the date picker and the Gantt: reading the values a page gives
 * (a day `YYYY-MM-DD`, an ISO date-time, a Date or epoch ms), the weeks of a month, the scales of
 * a timeline and the lanes that keep overlapping bars apart.
 *
 * A day written as `YYYY-MM-DD` is that day in the browser's time zone, not UTC midnight, so a
 * plan's day shows on its own day wherever the user is.
 */
import { currentLocale } from '@cornflow-ui/core/plugins/i18n'

/** A moment as a page may give it. */
export type CoreTimeValue = string | number | Date

const DAY_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

export const HOUR = 3_600_000
export const DAY = 24 * HOUR

/** A moment in epoch ms; `NaN` when it cannot be read. */
export function toTime(value: CoreTimeValue): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const day = DAY_ONLY.exec(value)
  if (day) return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])).getTime()
  return Date.parse(value)
}

/** Whether a value is a whole day (`YYYY-MM-DD`). */
export const isDayOnly = (value: CoreTimeValue) => typeof value === 'string' && DAY_ONLY.test(value)

const pad = (part: number) => String(part).padStart(2, '0')

/** The day of a moment, as `YYYY-MM-DD`, in the browser's time zone. */
export function dayKey(value: CoreTimeValue): string {
  const date = new Date(toTime(value))
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The month of a moment, as `YYYY-MM`. */
export const monthKey = (value: CoreTimeValue) => dayKey(value).slice(0, 7)

/** A day moved by `days` (also across months and daylight saving). */
export function addDays(day: string, days: number): string {
  const date = new Date(toTime(day))
  date.setDate(date.getDate() + days)
  return dayKey(date)
}

/** A month (`YYYY-MM`) moved by `months`. */
export function addMonths(month: string, months: number): string {
  const [year, index] = month.split('-').map(Number)
  const date = new Date(year, index - 1 + months, 1)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

/** The day of the week, 0 Sunday to 6 Saturday. */
export const weekday = (day: string) => new Date(toTime(day)).getDay()

/** The first day of the week that holds `day`, the week starting on `weekStartsOn`. */
export function startOfWeek(day: string, weekStartsOn = 1): string {
  return addDays(day, -((weekday(day) - weekStartsOn + 7) % 7))
}

/** The weeks shown for a month: whole weeks, from the one holding its first day to its last. */
export function monthWeeks(month: string, weekStartsOn = 1): string[][] {
  const first = `${month}-01`
  const last = addDays(`${addMonths(month, 1)}-01`, -1)
  const weeks: string[][] = []
  let day = startOfWeek(first, weekStartsOn)
  while (day <= last) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(day, index)))
    day = addDays(day, 7)
  }
  return weeks
}

/** Short names of the weekdays, in order from `weekStartsOn`, in the app's language. */
export function weekdayNames(weekStartsOn = 1, width: 'short' | 'narrow' = 'short'): string[] {
  const format = new Intl.DateTimeFormat(currentLocale.value, { weekday: width })
  // 2026-01-04 is a Sunday.
  return Array.from({ length: 7 }, (_, index) =>
    format.format(new Date(2026, 0, 4 + ((weekStartsOn + index) % 7))),
  )
}

/** A moment written in the app's language. */
export function formatTime(value: CoreTimeValue, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(currentLocale.value, options).format(new Date(toTime(value)))
}

/** "March 2026", in the app's language. */
export const formatMonth = (month: string) => formatTime(`${month}-01`, { month: 'long', year: 'numeric' })

/** "Mar 5, 2026", in the app's language. */
export const formatDay = (day: string) =>
  formatTime(day, { day: 'numeric', month: 'short', year: 'numeric' })

/** "Mar 2 – 8, 2026", in the app's language. */
export function formatDayRange(from: string, to: string): string {
  const format = new Intl.DateTimeFormat(currentLocale.value, { day: 'numeric', month: 'short', year: 'numeric' })
  return format.formatRange(new Date(toTime(from)), new Date(toTime(to)))
}

/** The whole day of a moment, from its midnight to the next. */
export function dayBounds(value: CoreTimeValue): [number, number] {
  const start = toTime(dayKey(value))
  return [start, toTime(addDays(dayKey(value), 1))]
}

/** Something with a start and an end, in epoch ms. */
export interface CoreTimeSpan {
  start: number
  end: number
}

/**
 * Puts each span in the first lane where it does not overlap the one before, so overlapping
 * spans sit one under the other. Gives the lane of each span, in the order given, and how many
 * lanes there are.
 */
export function assignLanes(spans: CoreTimeSpan[]): { lanes: number[]; count: number } {
  const order = spans.map((_, index) => index).sort((a, b) => spans[a].start - spans[b].start || spans[b].end - spans[a].end)
  const laneEnds: number[] = []
  const lanes = new Array<number>(spans.length).fill(0)
  for (const index of order) {
    const { start, end } = spans[index]
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(end)
    } else {
      laneEnds[lane] = end
    }
    lanes[index] = lane
  }
  return { lanes, count: laneEnds.length }
}

/** How a timeline is divided: what one column is, and how the two rows of its header read. */
export interface CoreTimeScale {
  key: CoreGanttScale
  /** The length of one column, in ms; months are worked out from the calendar. */
  unit: 'hour' | 'day' | 'week' | 'month'
  /** Width of one column, in px. */
  width: number
  /** The groups of the upper row of the header. */
  group: 'day' | 'week' | 'month' | 'year'
}

export type CoreGanttScale = 'hour' | 'day' | 'week' | 'month'

export const GANTT_SCALES: Record<CoreGanttScale, CoreTimeScale> = {
  hour: { key: 'hour', unit: 'hour', width: 44, group: 'day' },
  day: { key: 'day', unit: 'day', width: 56, group: 'week' },
  week: { key: 'week', unit: 'day', width: 18, group: 'month' },
  month: { key: 'month', unit: 'month', width: 96, group: 'year' },
}

/** The scale that shows a span of `ms` in a sensible number of columns. */
export function scaleFor(ms: number): CoreGanttScale {
  if (ms <= 3 * DAY) return 'hour'
  if (ms <= 31 * DAY) return 'day'
  if (ms <= 120 * DAY) return 'week'
  return 'month'
}

/** The start of the column that holds a moment. */
export function startOfUnit(time: number, unit: CoreTimeScale['unit'] | CoreTimeScale['group'], weekStartsOn = 1): number {
  const date = new Date(time)
  switch (unit) {
    case 'hour':
      date.setMinutes(0, 0, 0)
      return date.getTime()
    case 'day':
      return toTime(dayKey(date))
    case 'week':
      return toTime(startOfWeek(dayKey(date), weekStartsOn))
    case 'month':
      return new Date(date.getFullYear(), date.getMonth(), 1).getTime()
    case 'year':
      return new Date(date.getFullYear(), 0, 1).getTime()
  }
}

/** The start of the column after the one starting at `time`. */
export function nextUnit(time: number, unit: CoreTimeScale['unit'] | CoreTimeScale['group']): number {
  const date = new Date(time)
  switch (unit) {
    case 'hour':
      return time + HOUR
    case 'day':
      return toTime(addDays(dayKey(date), 1))
    case 'week':
      return toTime(addDays(dayKey(date), 7))
    case 'month':
      return new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
    case 'year':
      return new Date(date.getFullYear() + 1, 0, 1).getTime()
  }
}

/** The most columns a timeline draws: a scale that needs more for a window does not fit it. */
export const MAX_COLUMNS = 5000

/**
 * The columns between two moments, each with its start and end; at most `MAX_COLUMNS`, so the
 * last one may end before `end` (see `unitFits`).
 */
export function unitsBetween(
  start: number,
  end: number,
  unit: CoreTimeScale['unit'] | CoreTimeScale['group'],
  weekStartsOn = 1,
): CoreTimeSpan[] {
  const units: CoreTimeSpan[] = []
  let from = startOfUnit(start, unit, weekStartsOn)
  while (from < end && units.length < MAX_COLUMNS) {
    const to = nextUnit(from, unit)
    units.push({ start: from, end: to })
    from = to
  }
  return units
}

/** Whether the columns of `unit` cover the span between two moments within `MAX_COLUMNS`. */
export function unitFits(
  start: number,
  end: number,
  unit: CoreTimeScale['unit'] | CoreTimeScale['group'],
  weekStartsOn = 1,
): boolean {
  const units = unitsBetween(start, end, unit, weekStartsOn)
  return !units.length || units[units.length - 1].end >= end
}

/**
 * The days something covers, first and last included. A day-only end (`YYYY-MM-DD`) counts as a
 * whole day; a moment ends just before it, so an end at midnight closes the day before.
 */
export function daySpan(start: CoreTimeValue, end?: CoreTimeValue | null): [string, string] {
  const first = dayKey(start)
  if (end === undefined || end === null) return [first, first]
  const last = isDayOnly(end) ? (end as string) : dayKey(toTime(end) - 1)
  return [first, last < first ? first : last]
}

/** Whole days from one day to another (negative when `to` comes first). */
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY)
