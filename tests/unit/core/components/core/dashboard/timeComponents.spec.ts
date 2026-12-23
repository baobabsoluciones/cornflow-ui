import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import CoreCalendar, { type CoreCalendarEvent } from '@cornflow-ui/core/components/core/dashboard/CoreCalendar.vue'
import CoreCalendarMonth from '@cornflow-ui/core/components/core/dashboard/CoreCalendarMonth.vue'
import CoreDatePicker from '@cornflow-ui/core/components/core/dashboard/CoreDatePicker.vue'
import CoreGantt, { type CoreGanttBar, type CoreGanttRow } from '@cornflow-ui/core/components/core/dashboard/CoreGantt.vue'
import {
  DAY,
  HOUR,
  MAX_COLUMNS,
  addDays,
  addMonths,
  assignLanes,
  dayKey,
  daySpan,
  daysBetween,
  formatDayRange,
  monthWeeks,
  scaleFor,
  startOfWeek,
  toTime,
  unitFits,
  unitsBetween,
  weekdayNames,
} from '@cornflow-ui/core/components/core/dashboard/timeModel'
import { currentLocale } from '@cornflow-ui/core/plugins/i18n'

/** Wednesday 11 March 2026, 10:00 in the browser's time zone. */
const NOW = new Date(2026, 2, 11, 10, 0)

const at = (day: string, hour: number, minute = 0) => new Date(toTime(day) + hour * HOUR + minute * 60_000)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  currentLocale.value = 'en'
})

afterEach(() => {
  vi.useRealTimers()
})

describe('timeModel', () => {
  test('reads a day as that day in the browser, not as UTC midnight', () => {
    expect(new Date(toTime('2026-03-05')).getDate()).toBe(5)
    expect(new Date(toTime('2026-03-05')).getHours()).toBe(0)
    expect(dayKey('2026-03-05')).toBe('2026-03-05')
    expect(dayKey(at('2026-03-05', 23, 30))).toBe('2026-03-05')
    expect(Number.isNaN(toTime('not a date'))).toBe(true)
  })

  test('moves days and months across their ends', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -2)).toBe('2025-11')
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31)
  })

  test('lays a month out in whole weeks, from the day the week starts on', () => {
    const weeks = monthWeeks('2026-03')
    expect(weeks[0][0]).toBe('2026-02-23')
    expect(weeks.at(-1)!.at(-1)).toBe('2026-04-05')
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(monthWeeks('2026-03', 0)[0][0]).toBe('2026-03-01')
    expect(startOfWeek('2026-03-11')).toBe('2026-03-09')
    expect(weekdayNames(1)[0]).toBe('Mon')
    expect(weekdayNames(0)[0]).toBe('Sun')
  })

  test('covers the days of an event, the end day included and an end at midnight left out', () => {
    expect(daySpan('2026-03-02', '2026-03-04')).toEqual(['2026-03-02', '2026-03-04'])
    expect(daySpan(at('2026-03-02', 9), at('2026-03-03', 0))).toEqual(['2026-03-02', '2026-03-02'])
    expect(daySpan(at('2026-03-02', 20), at('2026-03-03', 6))).toEqual(['2026-03-02', '2026-03-03'])
    expect(daySpan('2026-03-02')).toEqual(['2026-03-02', '2026-03-02'])
  })

  test('puts overlapping spans in separate lanes and reuses a lane once it is free', () => {
    const { lanes, count } = assignLanes([
      { start: 0, end: 10 },
      { start: 5, end: 15 },
      { start: 10, end: 20 },
      { start: 16, end: 18 },
    ])
    expect(lanes).toEqual([0, 1, 0, 1])
    expect(count).toBe(2)
  })

  test('picks the scale for the span and cuts it in columns of the calendar', () => {
    expect(scaleFor(2 * DAY)).toBe('hour')
    expect(scaleFor(14 * DAY)).toBe('day')
    expect(scaleFor(60 * DAY)).toBe('week')
    expect(scaleFor(365 * DAY)).toBe('month')
    const months = unitsBetween(toTime('2026-01-15'), toTime('2026-04-02'), 'month')
    expect(months.map((unit) => dayKey(unit.start))).toEqual(['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'])
    const days = unitsBetween(toTime('2026-03-09'), toTime('2026-03-12'), 'day')
    expect(days).toHaveLength(3)
  })

  test('tells whether the columns of a scale cover a span within the most a timeline draws', () => {
    const start = toTime('2026-01-01')
    const end = toTime('2027-01-01')
    expect(unitFits(start, end, 'day')).toBe(true)
    expect(unitFits(start, end, 'hour')).toBe(false)
    expect(unitsBetween(start, end, 'hour')).toHaveLength(MAX_COLUMNS)
    expect(unitFits(start, start + 100 * DAY, 'hour')).toBe(true)
  })

  test('writes a range of days in the language of the app', () => {
    expect(formatDayRange('2026-03-09', '2026-03-15').replace(/\s/g, ' ')).toBe('Mar 9 – 15, 2026')
  })
})

describe('CoreCalendarMonth', () => {
  const mountMonth = (props: Record<string, unknown> = {}) =>
    mount(CoreCalendarMonth, { props: { month: '2026-03', ...props }, attachTo: document.body })

  const day = (wrapper: ReturnType<typeof mountMonth>, key: string) => wrapper.get(`[data-day="${key}"]`)

  test('shows the weeks of the month, today and the days outside it', () => {
    const wrapper = mountMonth()
    expect(wrapper.findAll('tbody tr')).toHaveLength(6)
    expect(wrapper.text()).toContain('March 2026')
    expect(day(wrapper, '2026-03-11').classes()).toContain('is-today')
    expect(day(wrapper, '2026-03-11').attributes('aria-current')).toBe('date')
    expect(day(wrapper, '2026-02-23').classes()).toContain('is-outside')
  })

  test('picks a day, and leaves out those it cannot pick', async () => {
    const wrapper = mountMonth({ min: '2026-03-05', disabled: (key: string) => key === '2026-03-20' })
    await day(wrapper, '2026-03-12').trigger('click')
    expect(wrapper.emitted('pick')).toEqual([['2026-03-12']])
    expect(day(wrapper, '2026-03-04').attributes('disabled')).toBeDefined()
    expect(day(wrapper, '2026-03-20').attributes('disabled')).toBeDefined()
  })

  test('shades a range between its ends and marks days with a tone', () => {
    const wrapper = mountMonth({ range: { from: '2026-03-10', to: '2026-03-13' }, marks: { '2026-03-16': 'danger' } })
    expect(day(wrapper, '2026-03-10').classes()).toEqual(expect.arrayContaining(['is-picked', 'is-range-start']))
    expect(day(wrapper, '2026-03-12').classes()).toContain('is-in-range')
    expect(day(wrapper, '2026-03-13').classes()).toContain('is-range-end')
    expect(day(wrapper, '2026-03-16').find('.core-calendar-month__mark').classes()).toContain('core-tone--danger')
  })

  test('moves between months with the arrows of the header', async () => {
    const wrapper = mountMonth()
    const [previous, next] = wrapper.findAll('header button')
    await next.trigger('click')
    await previous.trigger('click')
    expect(wrapper.emitted('update:month')).toEqual([['2026-04'], ['2026-02']])
  })

  test('moves the keyboard focus by day and week, and to the next month past its end', async () => {
    const wrapper = mountMonth({ selected: '2026-03-30' })
    expect(day(wrapper, '2026-03-30').attributes('tabindex')).toBe('0')
    await wrapper.get('table').trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(day(wrapper, '2026-03-31').attributes('tabindex')).toBe('0')
    await wrapper.get('table').trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.emitted('update:month')).toEqual([['2026-04']])
  })
})

describe('CoreDatePicker', () => {
  const mountPicker = (props: Record<string, unknown> = {}) =>
    mount(CoreDatePicker, { props, attachTo: document.body })

  const open = async (wrapper: ReturnType<typeof mountPicker>) => {
    await wrapper.get('.core-date-picker').trigger('click')
    await flushPromises()
  }

  const clickDay = async (key: string) => {
    document.body.querySelector<HTMLButtonElement>(`[data-day="${key}"]`)!.click()
    await flushPromises()
  }

  test('writes the day, or the placeholder while empty', () => {
    expect(mountPicker({ modelValue: '2026-03-05' }).text()).toContain('Mar 5, 2026')
    expect(mountPicker({ placeholder: 'Start' }).text()).toContain('Start')
  })

  test('opens on the month of its day and gives the day picked', async () => {
    const wrapper = mountPicker({ modelValue: '2026-01-20' })
    await open(wrapper)
    expect(document.body.textContent).toContain('January 2026')
    await clickDay('2026-01-22')
    expect(wrapper.emitted('update:modelValue')).toEqual([['2026-01-22']])
  })

  test('takes a range in two clicks, in either order', async () => {
    const wrapper = mountPicker({ range: true, modelValue: { from: null, to: null } })
    await open(wrapper)
    await clickDay('2026-03-18')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await clickDay('2026-03-09')
    expect(wrapper.emitted('update:modelValue')).toEqual([[{ from: '2026-03-09', to: '2026-03-18' }]])
  })

  test('takes a preset and empties with the clear button', async () => {
    const period = { from: '2026-03-01', to: '2026-03-07' }
    const wrapper = mountPicker({
      range: true,
      clearable: true,
      modelValue: { from: '2026-03-02', to: '2026-03-04' },
      presets: [{ label: 'First week', value: period }],
    })
    expect(wrapper.text()).toContain('Mar 2, 2026 – Mar 4, 2026')
    await open(wrapper)
    document.body.querySelector<HTMLButtonElement>('.core-date-picker__preset')!.click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([period])
    await wrapper.setProps({ modelValue: period })
    await wrapper.get('.core-date-picker__clear').trigger('click')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([{ from: null, to: null }])
  })
})

describe('CoreCalendar', () => {
  const events: CoreCalendarEvent[] = [
    { id: 'audit', title: 'Audit', start: '2026-03-09', end: '2026-03-11', tone: 'info' },
    { id: 'peak', title: 'Peak', start: '2026-03-06', end: '2026-03-10', tone: 'warning' },
    { id: 'service', title: 'Service', start: at('2026-03-11', 9), end: at('2026-03-11', 12), tone: 'danger' },
    { id: 'review', title: 'Review', start: at('2026-03-11', 13), end: at('2026-03-11', 14) },
    { id: 'training', title: 'Training', start: at('2026-03-11', 13, 30), end: at('2026-03-11', 15) },
  ]

  const mountCalendar = (props: Record<string, unknown> = {}) =>
    mount(CoreCalendar, { props: { events, date: '2026-03-11', ...props }, attachTo: document.body })

  const eventButton = (wrapper: ReturnType<typeof mountCalendar>, title: string) =>
    wrapper.findAll('.core-calendar__event').filter((item) => item.text().includes(title))

  test('draws events of whole days as bars across their days, cut at the end of the week', () => {
    const wrapper = mountCalendar()
    const peak = eventButton(wrapper, 'Peak')
    expect(peak).toHaveLength(2)
    expect(peak[0].classes()).toEqual(expect.arrayContaining(['is-bar', 'is-cut-end']))
    expect(peak[0].attributes('style')).toContain('grid-column: 5 / span 3')
    expect(peak[1].classes()).toContain('is-cut-start')
    expect(peak[1].attributes('style')).toContain('grid-column: 1 / span 2')
    expect(eventButton(wrapper, 'Audit')[0].attributes('style')).toContain('grid-column: 1 / span 3')
  })

  test('shows events with a time at their time, and "+n more" past the lanes of a day', async () => {
    const wrapper = mountCalendar({ maxLanes: 3, date: '2026-03-20' })
    expect(eventButton(wrapper, 'Service')[0].classes()).toContain('is-timed')
    expect(eventButton(wrapper, 'Service')[0].text()).toContain('9:00')
    const more = wrapper.get('.core-calendar__more')
    expect(more.text()).toBe('+1 more')
    await more.trigger('click')
    expect(wrapper.emitted('update:view')).toEqual([['week']])
    expect(wrapper.emitted('update:date')).toEqual([['2026-03-11']])
  })

  test('picks an event and a day', async () => {
    const wrapper = mountCalendar()
    await eventButton(wrapper, 'Audit')[0].trigger('click')
    expect(wrapper.emitted('update:selected')).toEqual([['audit']])
    expect(wrapper.emitted('select')![0][0]).toMatchObject({ id: 'audit' })
    await wrapper.findAll('.core-calendar__day-number')[3].trigger('click')
    expect(wrapper.emitted('pick-day')).toEqual([['2026-02-26']])
  })

  test('in the week, puts whole days in the band and the rest on the hours, side by side when they meet', () => {
    const wrapper = mountCalendar({ view: 'week', dayStart: 8, hourHeight: 40 })
    expect(wrapper.text()).toContain(formatDayRange('2026-03-09', '2026-03-15'))
    expect(wrapper.findAll('.core-calendar__band .core-calendar__event')).toHaveLength(2)
    const style = (title: string) => eventButton(wrapper, title)[0].attributes('style')
    expect(style('Service')).toContain('top: 40px')
    expect(style('Service')).toContain('height: 120px')
    expect(style('Service')).toContain('width: calc(100% - 4px)')
    expect(style('Review')).toContain('width: calc(50% - 4px)')
    expect(style('Training')).toContain('left: calc(50% + 2px)')
    expect(wrapper.find('.core-calendar__now').exists()).toBe(true)
  })

  test('moves by month or by week with the arrows, and back to today', async () => {
    const wrapper = mountCalendar()
    const [previous, next, today] = wrapper.findAll('.core-calendar__nav button')
    await next.trigger('click')
    expect(wrapper.emitted('update:date')!.at(-1)).toEqual(['2026-04-01'])
    await wrapper.setProps({ view: 'week', date: '2026-03-20' })
    await previous.trigger('click')
    expect(wrapper.emitted('update:date')!.at(-1)).toEqual(['2026-03-13'])
    await today.trigger('click')
    expect(wrapper.emitted('update:date')!.at(-1)).toEqual(['2026-03-11'])
  })
})

describe('CoreGantt', () => {
  const rows: CoreGanttRow[] = [
    { id: 'a', label: 'Press A', caption: '450 t', group: 'Forming' },
    { id: 'b', label: 'Press B', group: 'Forming' },
    { id: 'c', label: 'Oven' },
  ]
  const bars: CoreGanttBar[] = [
    { id: 1, row: 'a', start: '2026-03-09', end: '2026-03-11', label: 'Brackets', progress: 50 },
    { id: 2, row: 'a', start: '2026-03-10', end: '2026-03-12', label: 'Covers', warning: 'Overlaps' },
    {
      id: 3,
      row: 'b',
      start: '2026-03-11',
      end: '2026-03-14',
      label: 'Frames',
      segments: [{ start: '2026-03-11', end: '2026-03-12' }, { start: '2026-03-13', end: '2026-03-14', tone: 'neutral' }],
    },
    { id: 4, row: 'c', start: '2026-03-12', end: '2026-03-13', label: 'Batch', color: '#ff0000' },
  ]

  const mountGantt = (props: Record<string, unknown> = {}) =>
    mount(CoreGantt, {
      props: { rows, bars, start: '2026-03-09', end: '2026-03-16', ...props },
      attachTo: document.body,
    })

  const bar = (wrapper: ReturnType<typeof mountGantt>, label: string) =>
    wrapper.findAll('.core-gantt__bar').find((item) => item.attributes('aria-label')!.startsWith(label))!

  test('lays the window out in columns of the scale that fits it, with a header of two rows', () => {
    const wrapper = mountGantt()
    const cells = wrapper.findAll('.core-gantt__unit-cell')
    expect(cells).toHaveLength(7)
    expect(cells[0].text()).toBe('9 Mon')
    expect(cells[2].classes()).toContain('is-now')
    expect(wrapper.findAll('.core-gantt__weekend').filter((cell) => cell.isVisible())).toHaveLength(2)
    expect(wrapper.get('.core-gantt__group-cell').text()).toBe(formatDayRange('2026-03-09', '2026-03-15'))
  })

  test('places bars by their moments and stacks those that overlap', () => {
    const wrapper = mountGantt()
    const brackets = bar(wrapper, 'Brackets').attributes('style')!
    expect(brackets).toContain('left: 0px')
    expect(brackets).toContain('width: 112px')
    expect(brackets).toContain('top: 4px')
    expect(brackets).toContain('--progress: 50%')
    const covers = bar(wrapper, 'Covers').attributes('style')!
    expect(covers).toContain('left: 56px')
    expect(covers).toContain('top: 34px')
    expect(bar(wrapper, 'Batch').attributes('style')).toContain('--tone: #ff0000')
  })

  test('marks parts inside a bar and reads its warning', () => {
    const wrapper = mountGantt()
    const segments = bar(wrapper, 'Frames').findAll('.core-gantt__segment')
    expect(segments).toHaveLength(2)
    expect(segments[0].classes()).toContain('is-hatched')
    expect(segments[0].attributes('style')).toContain('left: 0px')
    expect(segments[1].classes()).toContain('core-tone--neutral')
    expect(segments[1].attributes('style')).toContain('left: 112px')
    expect(bar(wrapper, 'Covers').attributes('aria-label')).toContain('Overlaps')
    expect(bar(wrapper, 'Covers').find('.core-gantt__warning').exists()).toBe(true)
  })

  test('gathers rows under their group, which folds them', async () => {
    const wrapper = mountGantt()
    const toggle = wrapper.get('.core-gantt__group-toggle')
    expect(toggle.text()).toContain('Forming')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('.core-gantt__summary').attributes('style')).toContain('left: 0px')
    expect(wrapper.text()).toContain('Press A')
    await toggle.trigger('click')
    expect(wrapper.text()).not.toContain('Press A')
    expect(wrapper.text()).toContain('Oven')
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  test('picks a bar and a point', async () => {
    const wrapper = mountGantt({
      points: [{ id: 'p', row: 'c', at: '2026-03-12', label: 'Check', icon: 'mdi-check' }],
    })
    await bar(wrapper, 'Batch').trigger('click')
    expect(wrapper.emitted('update:selected')).toEqual([[4]])
    expect(wrapper.emitted('select')![0][0]).toMatchObject({ id: 4 })
    await wrapper.get('.core-gantt__point').trigger('click')
    expect(wrapper.emitted('select-point')![0][0]).toMatchObject({ id: 'p' })
  })

  test('draws markers, shaded ranges and the line of now inside the window', () => {
    const wrapper = mountGantt({
      markers: [{ at: '2026-03-13', label: 'Cut-off' }, { at: '2026-04-01', label: 'Outside' }],
      ranges: [{ from: '2026-03-14', to: '2026-03-16', label: 'Stop' }],
    })
    const markers = wrapper.findAll('.core-gantt__marker')
    expect(markers).toHaveLength(1)
    expect(markers[0].attributes('style')).toContain('left: 224px')
    expect(wrapper.get('.core-gantt__range').attributes('style')).toContain('width: 112px')
    const now = wrapper.get('.core-gantt__now').attributes('style')!
    expect(Number(/left: ([\d.]+)px/.exec(now)![1])).toBeCloseTo(56 * 2 + (56 * 10) / 24)
    expect(mountGantt({ showNow: false }).find('.core-gantt__now').exists()).toBe(false)
  })

  test('follows the scale asked for and offers the switch between those given', async () => {
    const wrapper = mountGantt({ scale: 'hour', scales: ['hour', 'day'] })
    expect(wrapper.findAll('.core-gantt__unit-cell')).toHaveLength(7 * 24)
    const options = wrapper.findAll('.core-segmented__option')
    expect(options.map((option) => option.text())).toEqual(['Hours', 'Days'])
    await options[1].trigger('click')
    expect(wrapper.emitted('update:scale')).toEqual([['day']])
  })

  test('offers only the scales that fit the window, and draws a scale that does not with the next one', () => {
    // A year of plan: hours would need more columns than a timeline draws.
    const wrapper = mountGantt({
      bars: [{ id: 9, row: 'a', start: '2026-10-05', end: '2026-10-08', label: 'Overhaul' }],
      start: '2026-01-01',
      end: '2027-01-01',
      scale: 'hour',
      scales: ['hour', 'day', 'month'],
    })
    expect(wrapper.findAll('.core-segmented__option').map((option) => option.text())).toEqual([
      'Days',
      'Months',
    ])
    expect(wrapper.findAll('.core-gantt__unit-cell')).toHaveLength(365)
    expect(bar(wrapper, 'Overhaul').exists()).toBe(true)
  })

  test('says so when there are no rows', () => {
    const wrapper = mount(CoreGantt, { props: { rows: [] } })
    expect(wrapper.text()).toContain('Nothing planned in this period')
  })
})
