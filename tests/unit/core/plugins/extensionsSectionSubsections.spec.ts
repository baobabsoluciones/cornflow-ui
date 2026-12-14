import { describe, test, expect, afterEach } from 'vitest'
import {
  registerPremiumModules,
  getPremiumSectionSubsections,
} from '@cornflow-ui/core/plugins/extensions'
import type { PremiumModule, PremiumSectionSubsection } from '@cornflow-ui/core/types/extension'

const view = (sectionId: string, path: string, extra: Partial<PremiumSectionSubsection> = {}) => ({
  sectionId,
  path,
  titleKey: path,
  icon: 'mdi-view',
  component: async () => ({}),
  ...extra,
})

afterEach(() => {
  registerPremiumModules([])
})

describe('getPremiumSectionSubsections', () => {
  test('is empty when no module adds views to the section', () => {
    expect(getPremiumSectionSubsections('plans')).toEqual([])
  })

  test('returns the visible views of the section from every enabled module, in module order', () => {
    const a: PremiumModule = {
      id: 'a',
      sectionSubsections: () => [
        view('plans', 'history', { beforeTables: true }),
        view('plans', 'hidden', { isVisible: () => false }),
        view('fleet', 'board'),
      ],
    }
    const b: PremiumModule = {
      id: 'b',
      sectionSubsections: () => [view('plans', 'timeline')],
    }
    const disabled: PremiumModule = {
      id: 'disabled',
      isEnabled: () => false,
      sectionSubsections: () => [view('plans', 'off')],
    }
    registerPremiumModules([a, b, disabled])

    expect(getPremiumSectionSubsections('plans').map((s) => s.path)).toEqual([
      'history',
      'timeline',
    ])
    expect(getPremiumSectionSubsections('fleet').map((s) => s.path)).toEqual(['board'])
  })
})
