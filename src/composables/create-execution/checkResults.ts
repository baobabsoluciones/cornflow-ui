/**
 * What the data checks of an instance found, as the create-execution page lists them: one finding
 * per check with a result, its columns titled as the checks schema says, errors first.
 *
 * A check returns rows, or a single value. A check of the checks schema may say which table of the
 * instance its result is about (`target`), so the page can take the user to those rows:
 *
 *   "target": { "table": "demand", "keys": { "day": "date" } }        rows of `demand` whose `day`
 *                                                                     is the check row's `date`
 *   "target": { "table": "parameters", "property": "slot_length" }    one key of a key/value table
 *   "target": { "table": "parameters", "property_from": "name" }      the key named by a column
 */
import { warnOnce } from '@cornflow-ui/core/utils/tablePresentation'

export interface CheckColumn {
  key: string
  title: string
}

/** The table of the instance a finding is about, and what of it. */
export interface CheckFindingTarget {
  /** Key of the instance table. */
  table: string
  /**
   * The key values of the rows of that table the finding is about, one entry per row of the check,
   * by column of the table (`{ day: '2025-01-06' }`). Empty for a key/value table.
   */
  rowKeys: Record<string, unknown>[]
  /** The keys of a key/value table the finding is about. Empty for a table of rows. */
  properties: string[]
}

export interface CheckResult {
  /** Key of the check in the checks schema. */
  key: string
  /** The check's `title` in the checks schema, or its key in words. */
  title: string
  description: string
  kind: 'error' | 'warning'
  /** `kind === 'warning'`: the check does not stop a solve. */
  isWarning: boolean
  /** The columns of the check table, titled as the checks schema says. */
  columns: CheckColumn[]
  /** What the check found, one record per row; a single value is one record, `{ value }`. */
  records: Record<string, unknown>[]
  /** The value of a check that returns a single value instead of rows; undefined otherwise. */
  value?: unknown
  /** Where in the data the finding is; null when the check does not say (`target`). */
  target: CheckFindingTarget | null
}

/** A finding of the data checks. Public: the actions an app adds to a finding receive it. */
export type CheckFinding = CheckResult

/** `capacity_by_line` → "Capacity by line": the name of a check table or column without a title. */
function keyInWords(key: string): string {
  const words = key.replaceAll('_', ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

/** The rows of a check table as records, and its columns: the schema's, then any others found. */
function checkTable(rows: unknown[], itemProperties: Record<string, any>) {
  const records = rows.map((row) => (isRecord(row) ? row : { value: row }))
  const keys = [...Object.keys(itemProperties)]
  for (const record of records) {
    for (const key of Object.keys(record)) if (!keys.includes(key)) keys.push(key)
  }
  const columns = keys
    .filter((key) => records.some((r) => key in r))
    .map((key) => ({ key, title: itemProperties[key]?.title || keyInWords(key) }))
  return { columns, records }
}

/**
 * What a check returned, as rows: a list is its rows, an object one row, and any other value that
 * says something (not null, not '', not false) a single value.
 */
function rowsOf(result: unknown): { rows: unknown[]; value?: unknown } {
  if (Array.isArray(result)) return { rows: result }
  if (isRecord(result)) return { rows: Object.keys(result).length > 0 ? [result] : [] }
  if (result === null || result === undefined || result === '' || result === false) return { rows: [] }
  return { rows: [result], value: result }
}

/** The `target` of a check with its result: the rows or the keys of the table it is about. */
function targetOf(
  key: string,
  declared: unknown,
  records: Record<string, unknown>[],
): CheckFindingTarget | null {
  if (declared === undefined || declared === null) return null
  if (!isRecord(declared) || typeof declared.table !== 'string' || !declared.table) {
    warnOnce(`Check "${key}": its target names no table, so its finding opens none.`)
    return null
  }
  const table = declared.table
  if (isRecord(declared.keys) && Object.keys(declared.keys).length > 0) {
    const keys = Object.entries(declared.keys).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    )
    return {
      table,
      rowKeys: records.map((record) =>
        Object.fromEntries(keys.map(([column, checkColumn]) => [column, record[checkColumn]])),
      ),
      properties: [],
    }
  }
  if (typeof declared.property === 'string' && declared.property) {
    return { table, rowKeys: [], properties: [declared.property] }
  }
  if (typeof declared.property_from === 'string' && declared.property_from) {
    const column = declared.property_from
    const names = records
      .map((record) => record[column])
      .filter((name) => name !== null && name !== undefined && name !== '')
      .map(String)
    return { table, rowKeys: [], properties: [...new Set(names)] }
  }
  warnOnce(`Check "${key}": its target has no keys, property nor property_from, so its finding opens no table.`)
  return null
}

/**
 * The checks that found something in `dataChecks` (the instance's), per the checks schema's
 * properties: a check is an error with `is_warning: false`, a warning otherwise. Errors first,
 * then the checks that found the most.
 */
export function checkResultsOf(
  checksProperties: Record<string, any>,
  dataChecks: Record<string, unknown>,
  valueTitle = 'Value',
): CheckResult[] {
  return Object.entries<any>(checksProperties)
    .map(([key, prop]): CheckResult => {
      const { rows, value } = rowsOf(dataChecks[key])
      const table = checkTable(
        rows,
        value === undefined ? (prop?.items?.properties ?? {}) : { value: { title: valueTitle } },
      )
      const kind = prop?.is_warning === false ? 'error' : 'warning'
      return {
        key,
        title: prop?.title || keyInWords(key),
        description: prop?.description ?? '',
        kind,
        isWarning: kind === 'warning',
        ...table,
        ...(value === undefined ? {} : { value }),
        target: rows.length > 0 ? targetOf(key, prop?.target, table.records) : null,
      }
    })
    .filter((result) => result.records.length > 0)
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'error' ? -1 : 1
      return b.records.length - a.records.length
    })
}

const keyText = (value: unknown) => (value === null || value === undefined ? '' : String(value))

/**
 * Says whether a row of the target table is one of the rows of the finding: every key column of
 * the row equals the one of some row of the check ("3" and 3 are the same key).
 */
export function findingRowMatcher(target: CheckFindingTarget): (row: Record<string, unknown>) => boolean {
  const columns = Object.keys(target.rowKeys[0] ?? {})
  if (columns.length === 0) return () => false
  const signature = (row: Record<string, unknown>) => columns.map((column) => keyText(row[column])).join('\u0000')
  const wanted = new Set(target.rowKeys.map(signature))
  return (row) => wanted.has(signature(row))
}
