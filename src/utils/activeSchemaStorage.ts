/**
 * The DAG the session works on, kept in sessionStorage (only with several DAGs): the store keeps it
 * there and restores it after a reload.
 */

/** sessionStorage key of the DAG the session works on. */
const ACTIVE_SCHEMA_STORAGE_KEY = 'activeSchema'

export function readStoredActiveSchema(): string | null {
  try {
    return sessionStorage.getItem(ACTIVE_SCHEMA_STORAGE_KEY)
  } catch {
    return null
  }
}

export function storeActiveSchema(schema: string): void {
  try {
    sessionStorage.setItem(ACTIVE_SCHEMA_STORAGE_KEY, schema)
  } catch {
    /* storage unavailable: the choice lasts until the page is reloaded */
  }
}

export function clearStoredActiveSchema(): void {
  try {
    sessionStorage.removeItem(ACTIVE_SCHEMA_STORAGE_KEY)
  } catch {
    /* storage unavailable: nothing was kept */
  }
}
