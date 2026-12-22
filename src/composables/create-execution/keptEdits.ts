/**
 * The edits made to the data that came from files, kept while the files change.
 *
 * Adding or removing a file builds every table again from the files. A table whose content in the
 * files is still the same goes on with the edits made to it; one whose content changed takes the
 * new one, and its edits are the ones to tell the user about. The edits of a table stay here while
 * its file is out or something needs a decision, so they come back with it.
 *
 * Everything is kept as JSON: nothing that changes the data on screen changes what is kept.
 */
interface KeptTable {
  /** The table as the files gave it. */
  read: string
  /** The table on screen: as it was loaded, or edited. */
  value: string
}

export interface KeptEditsState {
  loaded: Record<string, KeptTable>
  edited: Record<string, KeptTable>
}

type Tables = Record<string, any>

const asJson = (value: unknown) => JSON.stringify(value) ?? 'null'

export function createKeptEdits() {
  let loaded: Record<string, KeptTable> = {}
  let edited: Record<string, KeptTable> = {}

  return {
    /** Takes note of what the user changed of the data on screen, before it is built again. */
    collect(onScreen: Tables | null) {
      if (!onScreen) return
      for (const [table, { read, value }] of Object.entries(loaded)) {
        const now = asJson(onScreen[table])
        if (now !== value) edited[table] = { read, value: now }
        else if (edited[table]?.read === read) delete edited[table]
      }
    },

    /** `data` (just built from the files) with the edits in; `lost` are the tables that changed. */
    merge(data: Tables): { data: Tables; kept: string[]; lost: string[] } {
      const merged = { ...data }
      const kept: string[] = []
      const lost: string[] = []
      for (const [table, edit] of Object.entries(edited)) {
        if (!(table in data)) continue
        if (asJson(data[table]) === edit.read) {
          merged[table] = JSON.parse(edit.value)
          kept.push(table)
        } else {
          lost.push(table)
        }
      }
      return { data: merged, kept, lost }
    },

    /** The data on screen is now `instanceData`, built from `data` of the files. */
    setLoaded(data: Tables, instanceData: Tables) {
      loaded = Object.fromEntries(
        Object.keys(data).map((table) => [
          table,
          { read: asJson(data[table]), value: asJson(instanceData[table]) },
        ]),
      )
    },

    /** The table as it was loaded from the files, without edits; undefined when it did not. */
    loadedTable(table: string): any {
      return table in loaded ? JSON.parse(loaded[table].value) : undefined
    },

    /** The user knows these edits are gone: they do not come back. */
    forget(tables: string[]) {
      for (const table of tables) delete edited[table]
    },

    clear() {
      loaded = {}
      edited = {}
    },

    snapshot: (): KeptEditsState => ({ loaded: { ...loaded }, edited: { ...edited } }),

    restore(state: KeptEditsState | null | undefined) {
      loaded = { ...(state?.loaded ?? {}) }
      edited = { ...(state?.edited ?? {}) }
    },
  }
}
