import { describe, test, expect, vi, beforeEach } from 'vitest'

const { appSubsections, premiumSubsections } = vi.hoisted(() => ({
  appSubsections: {} as Record<string, any[]>,
  premiumSubsections: [] as any[],
}))

vi.mock('@/app/config', () => ({
  default: {
    getFrontendAutomationSectionSubsections: (sectionId: string) => appSubsections[sectionId] ?? [],
  },
}))
vi.mock('@cornflow-ui/core/plugins/extensions', () => ({
  getPremiumSectionSubsections: (sectionId: string) =>
    premiumSubsections.filter((s) => s.sectionId === sectionId),
}))

import {
  findSectionSubsection,
  getSectionSubsections,
} from '@cornflow-ui/core/utils/sectionSubsections'

const view = (path: string, extra: Record<string, unknown> = {}) => ({
  path,
  titleKey: path,
  icon: 'mdi-view',
  component: async () => ({ path }),
  ...extra,
})

const viewer = { roleNames: ['planner'], schema: 'planning_dag' }

describe('section subsections', () => {
  beforeEach(() => {
    for (const key of Object.keys(appSubsections)) delete appSubsections[key]
    premiumSubsections.length = 0
  })

  test("lists the modules' views first, then the app's", () => {
    premiumSubsections.push({ ...view('history'), sectionId: 'plans' })
    appSubsections.plans = [view('dashboard'), view('notes')]

    expect(getSectionSubsections('plans', viewer).map((def) => def.path)).toEqual([
      'history',
      'dashboard',
      'notes',
    ])
    expect(getSectionSubsections('fleet', viewer)).toEqual([])
  })

  test('leaves out the views of other roles and other DAGs', () => {
    appSubsections.plans = [
      view('open'),
      view('planning', { schemas: ['planning_dag'] }),
      view('stock', { schemas: ['stock_dag'] }),
      view('admin', { roles: ['admin'] }),
    ]
    premiumSubsections.push({ ...view('admin-history', { roles: ['admin'] }), sectionId: 'plans' })

    expect(getSectionSubsections('plans', viewer).map((def) => def.path)).toEqual([
      'open',
      'planning',
    ])
  })

  test("finds a view by its path; with the same path in a module and the app, the module's", async () => {
    const fromModule = { ...view('history'), sectionId: 'plans' }
    premiumSubsections.push(fromModule)
    appSubsections.plans = [view('history'), view('stock', { schemas: ['stock_dag'] })]

    expect(findSectionSubsection('plans', 'history', viewer)).toBe(fromModule)
    expect(findSectionSubsection('plans', 'stock', viewer)).toBeNull()
    expect(findSectionSubsection('plans', 'missing', viewer)).toBeNull()
  })
})
