import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  LAUNCH_SETTINGS_MAX_AGE_DAYS,
  clearLaunchSettings,
  launchSettingsKey,
  readLaunchSettings,
  writeLaunchSettings,
} from '@cornflow-ui/core/composables/create-execution/launchSettingsStore'

function fakeStorage(): Storage {
  const items = new Map<string, string>()
  return {
    get length() {
      return items.size
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, String(value)),
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
  }
}

describe('the settings of the last launch, kept in the browser', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 2, 9, 0))
    vi.stubGlobal('localStorage', fakeStorage())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  test('they are kept per DAG and user', () => {
    writeLaunchSettings(launchSettingsKey('rostering', 7), { rel_gap: 0.05, solver: 'greedy' })

    expect(readLaunchSettings(launchSettingsKey('rostering', 7))).toEqual({ rel_gap: 0.05, solver: 'greedy' })
    expect(readLaunchSettings(launchSettingsKey('rostering', 8))).toBeNull()
    expect(readLaunchSettings(launchSettingsKey('routing', 7))).toBeNull()
  })

  test('too old, they are not used any more', () => {
    const key = launchSettingsKey('rostering', 7)
    writeLaunchSettings(key, { rel_gap: 0.05 })

    vi.setSystemTime(new Date(2026, 10, 2 + LAUNCH_SETTINGS_MAX_AGE_DAYS + 1, 9, 0))
    expect(readLaunchSettings(key)).toBeNull()
    expect(localStorage.length).toBe(0)
  })

  test('signing out deletes them all, and nothing else of the browser', () => {
    writeLaunchSettings(launchSettingsKey('rostering', 7), { rel_gap: 0.05 })
    writeLaunchSettings(launchSettingsKey('routing', 7), { rel_gap: 0.1 })
    localStorage.setItem('theme', 'dark')

    clearLaunchSettings()

    expect(readLaunchSettings(launchSettingsKey('rostering', 7))).toBeNull()
    expect(readLaunchSettings(launchSettingsKey('routing', 7))).toBeNull()
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  test('what is stored and cannot be read is no settings', () => {
    localStorage.setItem(launchSettingsKey('rostering', 7), 'not json')
    expect(readLaunchSettings(launchSettingsKey('rostering', 7))).toBeNull()
  })

  test('without storage nothing is remembered, and nothing breaks', () => {
    vi.stubGlobal('localStorage', undefined)
    writeLaunchSettings(launchSettingsKey('rostering', 7), { rel_gap: 0.05 })
    expect(readLaunchSettings(launchSettingsKey('rostering', 7))).toBeNull()
    expect(() => clearLaunchSettings()).not.toThrow()
  })
})
