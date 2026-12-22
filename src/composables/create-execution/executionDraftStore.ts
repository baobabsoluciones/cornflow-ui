/**
 * Where an unfinished new execution is kept when the user leaves with "Save draft and leave",
 * so it can be picked up again on coming back. It lives in the browser (IndexedDB): instances can
 * be far larger than what localStorage holds, and files and data clone into it as they are.
 *
 * One draft per DAG and user. Every call fails soft: without IndexedDB (private windows, blocked
 * site data) there is simply no draft.
 */

import type { KeptEditsState } from '@cornflow-ui/core/composables/create-execution/keptEdits'

const DB_NAME = 'cornflow-ui'
const STORE = 'execution-drafts'
const VERSION = 1

/** A draft older than this is not offered any more: it is deleted when it is read. */
export const EXECUTION_DRAFT_MAX_AGE_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export interface ExecutionDraft {
  savedAt: string
  name: string
  description: string
  config: Record<string, any>
  /** Values of the load filters, by key. */
  filters?: Record<string, unknown>
  /** Instance data as it was on screen (with the row ids the edits refer to), or null. */
  instanceData: Record<string, any> | null
  /** Files picked and not loaded yet. */
  files: File[]
  loadedFileNames: string[]
  loadedFilters: Record<string, unknown> | null
  fromExecution: string | null
  /** The step of the guided flow the user was on. */
  step?: 'data' | 'review' | 'launch'
  /** What the user decided for the sources that matched no table, by source id. */
  sourceChoices?: Record<string, string | null>
  /** What the user decided for the tables that came from several sources, by table. */
  tableChoices?: Record<string, string>
  /** Unapplied table edits (`useTableChanges().snapshotState()`). */
  pendingChanges: unknown
  pendingChangesCount: number
  /** The data as the files gave it and the edits made to it, so adding a file keeps them. */
  keptEdits?: KeptEditsState
  /**
   * The ETL review not yet sent to the backend: the data the ETL returned (with its
   * `__metadata__`) and the origin switches as the user left them. Null without one.
   */
  etlReview?: {
    initialData: Record<string, any>
    tableSwitches: Record<string, any>
    parameterSwitches: Record<string, any>
  } | null
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const request = indexedDB.open(DB_NAME, VERSION)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) {
          request.result.createObjectStore(STORE)
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest,
): Promise<T | null> {
  return openDb().then(
    (db) =>
      new Promise((resolve) => {
        if (!db) return resolve(null)
        try {
          const request = action(db.transaction(STORE, mode).objectStore(STORE))
          request.onsuccess = () => resolve((request.result as T) ?? null)
          request.onerror = () => resolve(null)
        } catch {
          resolve(null)
        }
      }),
  )
}

export function draftKey(schema: string, userId: string | null | undefined) {
  return `${schema}:${userId ?? ''}`
}

/** The saved draft, or null when there is none or it is older than the maximum age. */
export async function readExecutionDraft(key: string): Promise<ExecutionDraft | null> {
  const draft = await run<ExecutionDraft>('readonly', (store) => store.get(key))
  if (!draft) return null
  const age = Date.now() - new Date(draft.savedAt).getTime()
  if (age > EXECUTION_DRAFT_MAX_AGE_DAYS * DAY_MS) {
    await deleteExecutionDraft(key)
    return null
  }
  return draft
}

/** Resolves false when the draft could not be stored. */
export async function writeExecutionDraft(
  key: string,
  draft: ExecutionDraft,
): Promise<boolean> {
  const db = await openDb()
  if (!db) return false
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE, 'readwrite')
      transaction.objectStore(STORE).put(draft, key)
      transaction.oncomplete = () => resolve(true)
      transaction.onerror = () => resolve(false)
      transaction.onabort = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}

export function deleteExecutionDraft(key: string): Promise<unknown> {
  return run('readwrite', (store) => store.delete(key))
}

/** Deletes every draft kept in this browser (the user logged out). */
export function clearExecutionDrafts(): Promise<unknown> {
  return run('readwrite', (store) => store.clear())
}
