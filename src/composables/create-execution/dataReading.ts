/**
 * What was understood from the files of a new execution, before it becomes the instance.
 *
 * Each file gives one or several **sources**: a sheet of a workbook, a CSV file, a key of a JSON
 * file. A source is matched to the table of the schema with its name; one that matches none is
 * offered the table whose columns it matches best, and one that looks like no table is left out.
 * A table that comes from several sources is a **conflict**: the rows are joined unless the user
 * picks one source. Nothing here reads files or talks to the backend: given the sources, the
 * schema and what the user decided, `readData` returns the data and the list to show.
 */

/** One sheet of a workbook, one CSV file or one key of a JSON file, as it was read. */
export interface DataSource {
  file: string
  /** Sheet, table or key name. */
  name: string
  kind: 'sheet' | 'file' | 'key'
  content: unknown
}

export type SourceStatus =
  /** Its name is a table of the schema. */
  | 'matched'
  /** The user said which table it is. */
  | 'matched-by-user'
  /** No table has its name, and it looks like one: the user has to say. */
  | 'unmatched'
  /** Not a table, or the user left it out: nothing of it reaches the instance. */
  | 'left-out'

export interface ReadSource {
  id: string
  file: string
  name: string
  kind: DataSource['kind']
  rows: number
  columns: string[]
  status: SourceStatus
  /** The table it became, when matched. */
  table: string | null
  /** The table whose columns it matches best, when no table has its name. */
  suggestion: string | null
  /** Left out because the user said so (it can be undone). */
  leftOutByUser: boolean
}

export interface MissingTable {
  table: string
  required: boolean
}

/** `'join'` (the rows of every source, or the keys with the later source winning) or a source id. */
export type TableChoice = string
export const JOIN_SOURCES = 'join'

export interface TableConflict {
  table: string
  /** `rows`: a list table, whose rows can be joined. `settings`: a key/value table. */
  kind: 'rows' | 'settings'
  /** The sources that became the table, in the order they were read, with their rows. */
  sources: { id: string; rows: number }[]
  choice: TableChoice
}

export interface UnreadableFile {
  file: string
  reason: string
}

export interface DataReading {
  sources: ReadSource[]
  missing: MissingTable[]
  conflicts: TableConflict[]
  unreadable: UnreadableFile[]
}

/** By source id: the table the user matched it to, or null to leave it out. */
export type SourceChoices = Record<string, string | null>
/** By table: `'join'` or the id of the only source to use. */
export type TableChoices = Record<string, TableChoice>

interface InstanceSchema {
  properties?: Record<string, any>
  required?: string[]
}

/** A source shares at least this part of its columns with the table it is offered. */
const SUGGESTION_MIN_SHARE = 0.5
/** Rows looked at to know the columns of a source. */
const COLUMN_SAMPLE_ROWS = 20

export function sourceId(source: Pick<DataSource, 'file' | 'name'>): string {
  return `${source.file}::${source.name}`
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRows(value: unknown): value is Record<string, any>[] {
  return Array.isArray(value) && value.every(isRecord)
}

function isSettingsTable(tableSchema: any): boolean {
  return tableSchema?.type === 'object' || (!tableSchema?.items && Boolean(tableSchema?.properties))
}

function tableColumns(tableSchema: any): string[] {
  const properties = isSettingsTable(tableSchema)
    ? tableSchema?.properties
    : tableSchema?.items?.properties
  return Object.keys(properties ?? {})
}

function rowCount(content: unknown): number {
  if (Array.isArray(content)) return content.length
  return isRecord(content) ? 1 : 0
}

function rowColumns(rows: Record<string, any>[]): string[] {
  const columns = new Set<string>()
  for (const row of rows.slice(0, COLUMN_SAMPLE_ROWS)) {
    for (const key of Object.keys(row)) columns.add(key)
  }
  return [...columns]
}

/**
 * A key/value sheet read as a list has its first pair as the header row. This puts it back:
 * `[{ horizon: 1, slot: 60 }]` (header "horizon | 1") becomes `{ horizon: 1, slot: 60 }`.
 */
export function rowsToSettings(rows: Record<string, any>[]): Record<string, any> {
  if (rows.length === 0) return {}
  let [keyColumn, valueColumn] = Object.keys(rows[0])
  // An object lists its number-like keys first: a first value such as 1 is not the key column.
  if (valueColumn !== undefined && /^\d+$/.test(keyColumn) && !/^\d+$/.test(valueColumn)) {
    ;[keyColumn, valueColumn] = [valueColumn, keyColumn]
  }
  const settings: Record<string, any> = { [keyColumn]: valueColumn ?? null }
  for (const row of rows) {
    const key = row[keyColumn]
    if (key === null || key === undefined || key === '') continue
    settings[String(key)] = valueColumn === undefined ? null : (row[valueColumn] ?? null)
  }
  return settings
}

/** The content of a source in the shape of `tableSchema`, or undefined when it cannot take it. */
function contentAs(content: unknown, tableSchema: any): unknown {
  if (isSettingsTable(tableSchema)) {
    if (isRecord(content)) return content
    return isRows(content) ? rowsToSettings(content) : undefined
  }
  return Array.isArray(content) ? content : undefined
}

const normal = (column: string) => column.trim().toLowerCase()

/** The table without a source of its name whose columns `content` matches best, if any does. */
function suggestTable(content: unknown, schema: InstanceSchema, taken: Set<string>): string | null {
  let best: { table: string; share: number; cover: number } | null = null
  for (const [table, tableSchema] of Object.entries(schema.properties ?? {})) {
    if (taken.has(table)) continue
    const shaped = contentAs(content, tableSchema)
    if (shaped === undefined) continue
    const columns = (isRecord(shaped) ? Object.keys(shaped) : rowColumns(shaped as any[])).map(normal)
    const expected = new Set(tableColumns(tableSchema).map(normal))
    if (columns.length === 0 || expected.size === 0) continue
    const shared = columns.filter((column) => expected.has(column)).length
    const share = shared / columns.length
    const cover = shared / expected.size
    if (shared === 0 || share < SUGGESTION_MIN_SHARE) continue
    if (!best || share > best.share || (share === best.share && cover > best.cover)) {
      best = { table, share, cover }
    }
  }
  return best?.table ?? null
}

/**
 * Matches the sources to the tables of the schema and builds the data of the instance.
 *
 * - `sourceChoices` says what the user decided for a source that matched no table.
 * - `tableChoices` says, for a table that came from several sources, whether to join them
 *   (the default: rows one after the other; for a key/value table, the later source wins key by
 *   key) or to use only one.
 *
 * `unreadable` of the returned reading is empty: the files that could not be read are the
 * caller's to add.
 */
export function readData(
  sources: DataSource[],
  schema: InstanceSchema | null | undefined,
  sourceChoices: SourceChoices = {},
  tableChoices: TableChoices = {},
): { reading: DataReading; data: Record<string, any> } {
  const tables = schema?.properties ?? {}
  const byName = new Set(sources.map((s) => s.name).filter((name) => name in tables))

  const contents = new Map<string, unknown>()
  const read = sources.map((source): ReadSource => {
    const id = sourceId(source)
    const tabular = isRecord(source.content) || isRows(source.content)
    const base = {
      id,
      file: source.file,
      name: source.name,
      kind: source.kind,
      rows: rowCount(source.content),
      columns: isRecord(source.content)
        ? Object.keys(source.content)
        : isRows(source.content)
          ? rowColumns(source.content)
          : [],
      suggestion: null as string | null,
      leftOutByUser: false,
    }
    if (source.name in tables) {
      contents.set(id, contentAs(source.content, tables[source.name]) ?? source.content)
      return { ...base, status: 'matched', table: source.name }
    }
    if (!tabular) return { ...base, status: 'left-out', table: null }

    const suggestion = suggestTable(source.content, { properties: tables }, byName)
    const choice = sourceChoices[id]
    if (choice === null) {
      return { ...base, suggestion, status: 'left-out', table: null, leftOutByUser: true }
    }
    if (typeof choice === 'string' && choice in tables) {
      const shaped = contentAs(source.content, tables[choice])
      if (shaped !== undefined) {
        contents.set(id, shaped)
        return { ...base, suggestion, status: 'matched-by-user', table: choice }
      }
    }
    return suggestion
      ? { ...base, suggestion, status: 'unmatched', table: null }
      : { ...base, status: 'left-out', table: null }
  })

  const data: Record<string, any> = {}
  const conflicts: TableConflict[] = []
  for (const table of Object.keys(tables)) {
    const from = read.filter((source) => source.table === table)
    if (from.length === 0) continue
    if (from.length === 1) {
      data[table] = contents.get(from[0].id)
      continue
    }
    const settings = isSettingsTable(tables[table])
    const picked = from.find((source) => source.id === tableChoices[table])
    const choice = picked ? picked.id : JOIN_SOURCES
    conflicts.push({
      table,
      kind: settings ? 'settings' : 'rows',
      sources: from.map((source) => ({ id: source.id, rows: source.rows })),
      choice,
    })
    if (picked) {
      data[table] = contents.get(picked.id)
    } else if (settings) {
      data[table] = Object.assign({}, ...from.map((source) => contents.get(source.id)))
    } else {
      data[table] = from.flatMap((source) => contents.get(source.id) as any[])
    }
  }

  const required = new Set(schema?.required ?? [])
  const missing = Object.keys(tables)
    .filter((table) => !(table in data))
    .map((table) => ({ table, required: required.has(table) }))

  return { reading: { sources: read, missing, conflicts, unreadable: [] }, data }
}

/** What keeps the data from being used: the planner has to do something about each. */
export function readingBlockers(reading: DataReading): number {
  return (
    reading.unreadable.length +
    reading.sources.filter((source) => source.status === 'unmatched').length +
    reading.missing.filter((table) => table.required).length
  )
}

/**
 * Whether the reading needs no look from the planner: every source matched a table by its name,
 * no table came from two sources, no file failed and no required table is missing.
 */
export function readingPassesByItself(reading: DataReading): boolean {
  return (
    readingBlockers(reading) === 0 &&
    reading.conflicts.length === 0 &&
    reading.sources.length > 0 &&
    reading.sources.every((source) => source.status === 'matched')
  )
}
