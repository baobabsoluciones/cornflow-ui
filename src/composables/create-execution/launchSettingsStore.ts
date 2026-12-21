/**
 * The settings of the user's last launch (parameters and solver), kept in the browser so the next
 * execution of that DAG starts from them. One entry per DAG and user, in localStorage.
 *
 * Every call fails soft: without storage (private windows, blocked site data) nothing is
 * remembered. The entries are deleted on sign-out and are not used once they are older than
 * `LAUNCH_SETTINGS_MAX_AGE_DAYS`.
 */

const PREFIX = 'cornflow-ui:launch-settings:'

/** Settings older than this are not used any more: they are deleted when they are read. */
export const LAUNCH_SETTINGS_MAX_AGE_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

interface StoredSettings {
  savedAt: string
  values: Record<string, unknown>
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function launchSettingsKey(schema: string, userId: string | number | null | undefined) {
  return `${PREFIX}${schema}:${userId ?? ''}`
}

/** The settings of the last launch, or null when there are none or they are too old. */
export function readLaunchSettings(key: string): Record<string, unknown> | null {
  try {
    const raw = storage()?.getItem(key)
    if (!raw) return null
    const stored = JSON.parse(raw) as StoredSettings
    const age = Date.now() - new Date(stored.savedAt).getTime()
    if (!stored.values || typeof stored.values !== 'object' || !(age <= LAUNCH_SETTINGS_MAX_AGE_DAYS * DAY_MS)) {
      storage()?.removeItem(key)
      return null
    }
    return stored.values
  } catch {
    return null
  }
}

export function writeLaunchSettings(key: string, values: Record<string, unknown>) {
  try {
    const stored: StoredSettings = { savedAt: new Date().toISOString(), values }
    storage()?.setItem(key, JSON.stringify(stored))
  } catch {
    // Nothing is remembered
  }
}

/** Deletes the settings remembered in this browser, of every DAG and user (the user signed out). */
export function clearLaunchSettings() {
  try {
    const store = storage()
    if (!store) return
    const keys: string[] = []
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (key?.startsWith(PREFIX)) keys.push(key)
    }
    for (const key of keys) store.removeItem(key)
  } catch {
    // Nothing to delete
  }
}
