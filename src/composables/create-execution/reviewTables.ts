/**
 * reviewTables.ts — The tables of the data as the review lists them: each with its name, its
 * size, its group and the view it opens in (see `utils/tablePresentation.ts`).
 */
import {
  SETTINGS_LIST_MAX_KEYS,
  readableName,
  resolveTablePresentation,
  sentenceCase,
  warnOnce,
  type ShownView,
  type TablePresentationOverride,
  type TableView,
} from '@cornflow-ui/core/utils/tablePresentation'

/** A table as whatever shows the data knows it (`ExecutionTableSummary`). */
export interface ReviewTableSource {
  key: string
  label: string
  rows: number
  pending: number
  isObject: boolean
}

export interface ReviewTable extends ReviewTableSource {
  /** Name of its group; '' when it has none. */
  group: string
  /** What it says about itself, from the schema's description. */
  description: string
  /** The view it opens in, before looking at its rows. */
  view: ShownView
  /** The declared view, when it is the one in use. */
  declared: TableView | null
  /** What the data checks found in it: the worst kind, and how many rows (or settings). */
  finding?: { kind: 'error' | 'warning'; count: number } | null
}

export interface ReviewTableGroup {
  /** Name of the group; '' for the tables that have none. */
  name: string
  tables: ReviewTable[]
}

/** The view a table opens in: the declared one where it fits the table, else the fallback. */
function shownViewOf(table: ReviewTableSource, declared: TableView | null): ShownView {
  if (declared?.type === 'table') return 'table'
  if (declared?.type === 'form') {
    if (table.isObject) return 'settings'
    warnOnce(`Table "${table.key}" is not a table of one record, so it is shown as a table, not as a form.`)
    return 'table'
  }
  if (declared?.type === 'heatmap') {
    if (!table.isObject) return 'heatmap'
    warnOnce(`Table "${table.key}" is a table of one record, so it is not shown as a heatmap.`)
  }
  if (!table.isObject) return 'table'
  return table.rows <= SETTINGS_LIST_MAX_KEYS ? 'settings' : 'compact'
}

/**
 * The tables with their names, groups and views. `schemaTables` is `properties` of the instance
 * schema and `overrides`, `createExecution.tables` of the app's configuration.
 */
export function describeReviewTables(
  tables: ReviewTableSource[],
  schemaTables: Record<string, any>,
  overrides: Record<string, TablePresentationOverride> | null | undefined,
  locale: string,
  text: (value: unknown) => string,
): ReviewTable[] {
  return tables.map((table) => {
    const schema = schemaTables?.[table.key]
    const { group, view } = resolveTablePresentation(table.key, schema, overrides?.[table.key], locale)
    return {
      ...table,
      label: schema ? readableName(schema.title, table.key, locale) : sentenceCase(table.label),
      group,
      description: text(schema?.description),
      view: shownViewOf(table, view),
      declared: view,
    }
  })
}

/**
 * The tables by group, in the order the groups first appear. The tables with no group go last,
 * under an empty name; when no table has a group, they are the only group.
 */
export function groupReviewTables(tables: ReviewTable[]): ReviewTableGroup[] {
  const groups = new Map<string, ReviewTable[]>()
  for (const table of tables) {
    if (!groups.has(table.group)) groups.set(table.group, [])
    groups.get(table.group)?.push(table)
  }
  const named = [...groups.entries()].filter(([name]) => name !== '')
  const loose = groups.get('')
  return [
    ...named.map(([name, list]) => ({ name, tables: list })),
    ...(loose ? [{ name: '', tables: loose }] : []),
  ]
}
