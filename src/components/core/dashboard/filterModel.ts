/**
 * The filters of a dashboard, declared once: what each one is (a pick in a list, several picks,
 * a date range, a search, a switch between options), its empty value, whether it is set, how it
 * filters rows held in the browser and how it is written in the URL.
 *
 * `CoreFilterBar` draws them and `useDashboardFilters` keeps their values.
 */

/** An option of a list filter. */
export interface CoreFilterOption {
  value: unknown
  title: string
  /** Rows the option would leave, shown beside it. */
  count?: number
}

/** A range of days, both ends as `YYYY-MM-DD`; a `null` end leaves that side open. */
export interface CoreDateRange {
  from: string | null
  to: string | null
}

/** A ready-made range of a date filter ("This week", "Next 4 weeks"). */
export interface CoreDatePreset {
  key: string
  label: string
  from: string | null
  to: string | null
}

interface CoreFilterBase {
  key: string
  label: string
  icon?: string
  /**
   * What the filter compares in a row, when the page filters rows in the browser
   * (`matchesFilters`). Without it, the row's property named as the filter's `key`.
   */
  accessor?: (row: any) => unknown
}

/** One option of a list, or all of them (`null`). */
export interface CoreSelectFilter extends CoreFilterBase {
  type: 'select'
  options: CoreFilterOption[]
  searchable?: boolean
}

/** Several options of a list; none picked is all of them (`[]`). */
export interface CoreMultiFilter extends CoreFilterBase {
  type: 'multi'
  options: CoreFilterOption[]
}

/**
 * Joined buttons where one is always picked, the first by default. Usually it switches a view
 * (units or hours), so it filters rows only when it has an `accessor`; then `allValue` is the
 * option that leaves every row.
 */
export interface CoreSegmentedFilter extends CoreFilterBase {
  type: 'segmented'
  options: { value: unknown; label: string }[]
  allValue?: unknown
}

/** A range of days, with optional limits and ready-made ranges. */
export interface CoreDateRangeFilter extends CoreFilterBase {
  type: 'dateRange'
  min?: string
  max?: string
  presets?: CoreDatePreset[]
}

/** Text searched in the rows; by default, in all their values. */
export interface CoreSearchFilter extends CoreFilterBase {
  type: 'search'
  placeholder?: string
}

export type CoreFilterField =
  | CoreSelectFilter
  | CoreMultiFilter
  | CoreSegmentedFilter
  | CoreDateRangeFilter
  | CoreSearchFilter

/** The value of each filter, by key. */
export type CoreFilterValues = Record<string, unknown>

/** Same value on both sides, comparing as text (ids may come as numbers or strings). */
export const sameFilterValue = (a: unknown, b: unknown): boolean =>
  a === b || (a != null && b != null && String(a) === String(b))

/** The value of a filter that filters nothing. */
export function emptyFilterValue(field: CoreFilterField): unknown {
  switch (field.type) {
    case 'select':
      return null
    case 'multi':
      return []
    case 'segmented':
      return field.options[0]?.value ?? null
    case 'dateRange':
      return { from: null, to: null } satisfies CoreDateRange
    case 'search':
      return ''
  }
}

/** Every filter at its empty value, then the `defaults` given. */
export function initialFilters(
  fields: CoreFilterField[],
  defaults: CoreFilterValues = {},
): CoreFilterValues {
  return Object.fromEntries(
    fields.map((field) => [field.key, field.key in defaults ? defaults[field.key] : emptyFilterValue(field)]),
  )
}

const asRange = (value: unknown): CoreDateRange => {
  const range = (value ?? {}) as Partial<CoreDateRange>
  return { from: range.from ?? null, to: range.to ?? null }
}

/** Whether two values of a filter are the same. */
export function sameFilter(field: CoreFilterField, a: unknown, b: unknown): boolean {
  switch (field.type) {
    case 'multi': {
      const left = (a as unknown[] | null) ?? []
      const right = (b as unknown[] | null) ?? []
      return (
        left.length === right.length &&
        left.every((value) => right.some((other) => sameFilterValue(value, other)))
      )
    }
    case 'dateRange': {
      const left = asRange(a)
      const right = asRange(b)
      return left.from === right.from && left.to === right.to
    }
    case 'search':
      return String(a ?? '').trim() === String(b ?? '').trim()
    default:
      return sameFilterValue(a ?? null, b ?? null)
  }
}

/** The day of a date written as text or given as a Date, as `YYYY-MM-DD`. */
function dayOf(value: unknown): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    const pad = (part: number) => String(part).padStart(2, '0')
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  return null
}

function readRow(field: CoreFilterField, row: any): unknown {
  if (field.accessor) return field.accessor(row)
  if (field.type === 'search') {
    return Object.values(row ?? {})
      .filter((value) => value != null && typeof value !== 'object')
      .join(' ')
  }
  return row?.[field.key]
}

/** Whether a row passes one filter. */
export function matchesFilter(field: CoreFilterField, value: unknown, row: any): boolean {
  switch (field.type) {
    case 'select':
      return value == null || sameFilterValue(readRow(field, row), value)
    case 'multi': {
      const picked = (value as unknown[] | null) ?? []
      if (!picked.length) return true
      const read = readRow(field, row)
      const values = Array.isArray(read) ? read : [read]
      return values.some((item) => picked.some((pick) => sameFilterValue(item, pick)))
    }
    case 'segmented':
      if (!field.accessor || sameFilterValue(value, field.allValue)) return true
      return sameFilterValue(field.accessor(row), value)
    case 'dateRange': {
      const { from, to } = asRange(value)
      if (!from && !to) return true
      const day = dayOf(readRow(field, row))
      if (!day) return false
      return (!from || day >= from) && (!to || day <= to)
    }
    case 'search': {
      const text = String(value ?? '').trim().toLocaleLowerCase()
      if (!text) return true
      return String(readRow(field, row) ?? '').toLocaleLowerCase().includes(text)
    }
  }
}

/** Whether a row passes every filter. */
export function matchesFilters(row: any, values: CoreFilterValues, fields: CoreFilterField[]): boolean {
  return fields.every((field) => matchesFilter(field, values[field.key], row))
}

/** The filters as URL query values: only the ones that differ from `base`. */
export function encodeFilters(
  fields: CoreFilterField[],
  values: CoreFilterValues,
  base: CoreFilterValues,
): Record<string, string> {
  const query: Record<string, string> = {}
  for (const field of fields) {
    const value = values[field.key]
    if (sameFilter(field, value, base[field.key])) continue
    switch (field.type) {
      case 'multi':
        query[field.key] = ((value as unknown[] | null) ?? []).map(String).join(',')
        break
      case 'dateRange': {
        const { from, to } = asRange(value)
        query[field.key] = `${from ?? ''}..${to ?? ''}`
        break
      }
      default:
        query[field.key] = value == null ? '' : String(value)
    }
  }
  return query
}

/** The option whose value reads as `text`, so a number in the URL comes back as a number. */
const optionValue = (options: { value: unknown }[], text: string) =>
  options.find((option) => String(option.value) === text)?.value

/**
 * The filters read from URL query values, over `base`. A value that is not one of the options
 * (or not a range) is left at its base value.
 */
export function decodeFilters(
  fields: CoreFilterField[],
  query: Record<string, unknown>,
  base: CoreFilterValues,
): CoreFilterValues {
  const values = { ...base }
  for (const field of fields) {
    const raw = query[field.key]
    const text = Array.isArray(raw) ? raw[0] : raw
    if (typeof text !== 'string') continue
    switch (field.type) {
      case 'select': {
        if (text === '') values[field.key] = null
        const value = optionValue(field.options, text)
        if (value !== undefined) values[field.key] = value
        break
      }
      case 'segmented': {
        const value = optionValue(field.options, text)
        if (value !== undefined) values[field.key] = value
        break
      }
      case 'multi':
        values[field.key] = text
          .split(',')
          .map((part) => optionValue(field.options, part))
          .filter((value) => value !== undefined)
        break
      case 'dateRange': {
        const match = /^(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/.exec(text)
        if (match) values[field.key] = { from: match[1] ?? null, to: match[2] ?? null }
        break
      }
      case 'search':
        values[field.key] = text
        break
    }
  }
  return values
}
