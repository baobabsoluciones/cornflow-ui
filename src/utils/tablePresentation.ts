/**
 * tablePresentation.ts — How a table of the instance is shown when it is reviewed: the group it
 * is listed under and the view it opens in.
 *
 * A DAG declares both on the table, in its instance schema (`group`, `view`), and an app can set
 * them for a table in `createExecution.tables` of its configuration, which wins. With neither, a
 * key/value table is a settings list (a compact table when it has many keys) and any other a
 * table. A `view` that is not understood, or that names a column the table does not have, falls
 * back to the table and says so in the console. See docs/create-execution-flows.md.
 */
import { resolveTitleWithLocale } from '@cornflow-ui/core/utils/i18nUtils'
import { formatColumnKey } from '@cornflow-ui/core/utils/dataTable'

/** A key/value table with no declared view is a settings list up to this many keys. */
export const SETTINGS_LIST_MAX_KEYS = 8
/** A heatmap with more cells than this is shown as a table. */
export const HEATMAP_MAX_CELLS = 2000

export interface HeatmapView {
  type: 'heatmap'
  /** The column whose values are the rows of the grid. */
  rows: string
  /** The column whose values are the columns of the grid. */
  columns: string
  /** The column with the number of each cell. */
  value: string
}

/** `view` of a table, as the schema or the app declares it. */
export type TableView = { type: 'form' } | { type: 'table' } | HeatmapView

/** What `createExecution.tables.<table>` of the app's configuration can set. */
export interface TablePresentationOverride {
  group?: string | Record<string, string>
  view?: unknown
}

/** How a table is shown: a settings list, a compact table of settings, a heatmap or the table. */
export type ShownView = 'settings' | 'compact' | 'heatmap' | 'table'

const warned = new Set<string>()

/** Says something in the console once, so a wrong hint does not fill it. */
export function warnOnce(message: string) {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(message)
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** A declared `view` as a `TableView`, or null when it is missing or not understood. */
export function parseTableView(raw: unknown, table = ''): TableView | null {
  if (raw == null) return null
  if (raw === 'form' || raw === 'table') return { type: raw }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const view = raw as Record<string, unknown>
    if (view.type === 'form' || view.type === 'table') return { type: view.type }
    if (view.type === 'heatmap' && isText(view.rows) && isText(view.columns) && isText(view.value)) {
      return { type: 'heatmap', rows: view.rows, columns: view.columns, value: view.value }
    }
  }
  warnOnce(
    `The view of table "${table}" is not understood, so it is shown as a table: ${JSON.stringify(raw)}`,
  )
  return null
}

/**
 * A name for people: never all in capitals ("DEMAND" → "Demand"), and with a capital first.
 * Capitals inside a name that has lower case too are kept ("Gap of the MIP").
 */
export function sentenceCase(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return trimmed
  const base =
    trimmed === trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase()
      ? trimmed.toLowerCase()
      : trimmed
  return base.charAt(0).toUpperCase() + base.slice(1)
}

/** The name of a table, column or setting: the schema's `title`, else its key in words. */
export function readableName(title: unknown, key: string, locale: string): string {
  const fromSchema = resolveTitleWithLocale(title as any, locale, '')
  return sentenceCase(isText(fromSchema) && fromSchema !== key ? fromSchema : formatColumnKey(key))
}

/** A text of the schema that can come in several languages (`description`, `unit`), or ''. */
export function schemaText(value: unknown, locale: string): string {
  const text = resolveTitleWithLocale(value as any, locale, '')
  return isText(text) ? text : ''
}

export interface TablePresentation {
  /** Name of the group, in the language of the screen; '' when the table has none. */
  group: string
  /** The declared view that applies, or null when none (or none understood) was declared. */
  view: TableView | null
}

/** Group and view of a table: the app's, then the schema's. */
export function resolveTablePresentation(
  table: string,
  tableSchema: Record<string, unknown> | null | undefined,
  override: TablePresentationOverride | null | undefined,
  locale: string,
): TablePresentation {
  const group = override?.group ?? tableSchema?.group
  const fromApp = parseTableView(override?.view, table)
  return {
    group: schemaText(group, locale),
    view: fromApp ?? parseTableView(tableSchema?.view, table),
  }
}

export interface HeatmapModel {
  rows: unknown[]
  columns: unknown[]
  /** `cells[row][column]`: the number, or null where the table has no row for that pair. */
  cells: Array<Array<number | null>>
  min: number
  max: number
}

const compareValues = (a: unknown, b: unknown) =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), undefined, { numeric: true })

/**
 * The grid of a heatmap from the rows of its table, or null when it cannot be one: a declared
 * column that no row has, a value that is not a number, two rows for the same cell, no rows, or
 * more cells than `maxCells`.
 */
export function buildHeatmap(
  tableRows: Array<Record<string, unknown>>,
  view: HeatmapView,
  read: (row: Record<string, unknown>, key: string) => unknown = (row, key) => row[key],
  maxCells = HEATMAP_MAX_CELLS,
): HeatmapModel | null {
  if (tableRows.length === 0) return null
  const has = (key: string) => tableRows.some((row) => key in row)
  if (!has(view.rows) || !has(view.columns) || !has(view.value)) return null

  const rowAt = new Map<unknown, number>()
  const columnAt = new Map<unknown, number>()
  const values = new Map<string, number>()
  for (const row of tableRows) {
    const rowValue = read(row, view.rows)
    const columnValue = read(row, view.columns)
    if (rowValue == null || columnValue == null) return null
    const raw = read(row, view.value)
    if (!rowAt.has(rowValue)) rowAt.set(rowValue, rowAt.size)
    if (!columnAt.has(columnValue)) columnAt.set(columnValue, columnAt.size)
    if (rowAt.size * columnAt.size > maxCells) return null
    if (raw == null || raw === '') continue
    const number = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(number)) return null
    const cell = `${rowAt.get(rowValue)}:${columnAt.get(columnValue)}`
    if (values.has(cell)) return null
    values.set(cell, number)
  }

  const rows = [...rowAt.keys()].sort(compareValues)
  const columns = [...columnAt.keys()].sort(compareValues)
  const cells = rows.map((rowValue) =>
    columns.map((columnValue) => values.get(`${rowAt.get(rowValue)}:${columnAt.get(columnValue)}`) ?? null),
  )
  const numbers = [...values.values()]
  return {
    rows,
    columns,
    cells,
    min: numbers.length ? Math.min(...numbers) : 0,
    max: numbers.length ? Math.max(...numbers) : 0,
  }
}
