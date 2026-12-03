import { describe, test, expect, vi, beforeEach } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

const { state } = vi.hoisted(() => ({
  state: {
    store: {} as Record<string, any>,
    sections: [] as any[],
    parameters: {} as Record<string, any>,
  },
}))

vi.mock('@cornflow-ui/core/stores/general', () => ({ useGeneralStore: () => state.store }))
// The app sections that need an execution: '/plan-summary' (see isOnInstanceDependentRoute).
vi.mock('@/app/config', () => ({
  default: { getInstanceDependentAppRoutePrefixes: () => ['/plan-summary'] },
}))
vi.mock('@cornflow-ui/core/utils/appParameters', () => ({ getAppParameters: () => state.parameters }))
vi.mock('@cornflow-ui/core/composables/navigation/useDrawerSections', () => ({
  useDrawerSections: () => ({ sections: computed(() => state.sections) }),
}))

import {
  resolveExecutionLanding,
  useExecutionLanding,
} from '@cornflow-ui/core/composables/navigation/useExecutionLanding'

const HISTORY = { key: 'history', scope: 'general', title: 'History', to: '/history-execution' }
const MASTER_DATA = {
  key: 'master-data',
  scope: 'general',
  title: 'Master data',
  subPages: [{ title: 'Plants', to: '/configuration/plants' }],
}
const PLAN_SUMMARY = { key: 'app-0', scope: 'execution', title: 'Plan summary', to: '/plan-summary' }
const INPUT_DATA = {
  key: 'input-data',
  scope: 'execution',
  title: 'Input data',
  subPages: [
    { title: 'Input data', to: '/input-data/group/input' },
    { title: 'Checks', to: '/input-data/group/checks' },
  ],
}
const RESULTS = {
  key: 'results',
  scope: 'execution',
  title: 'Results',
  subPages: [
    { title: 'Solution data', to: '/results/group/solution' },
    { title: 'Dashboard', to: '/results-dashboard' },
  ],
}
const SECTIONS = [HISTORY, PLAN_SUMMARY, MASTER_DATA, INPUT_DATA, RESULTS] as any[]

const land = (options: Partial<Parameters<typeof resolveExecutionLanding>[0]> = {}) =>
  resolveExecutionLanding({ sections: SECTIONS, path: '/history-execution', hasSolution: true, ...options })

describe('resolveExecutionLanding', () => {
  test('without a default view, opens the first page of the results', () => {
    expect(land()).toBe('/results/group/solution')
    expect(land({ view: null })).toBe('/results/group/solution')
    expect(land({ view: '' })).toBe('/results/group/solution')
  })

  test('opens the default view, with or without its leading slash', () => {
    expect(land({ view: 'plan-summary' })).toBe('/plan-summary')
    expect(land({ view: '/results-dashboard' })).toBe('/results-dashboard')
  })

  test('a group as default view opens its first page', () => {
    expect(land({ view: 'input-data' })).toBe('/input-data/group/input')
    expect(land({ view: 'results' })).toBe('/results/group/solution')
  })

  test('a default view the menu does not offer opens the results', () => {
    expect(land({ view: 'roles-management' })).toBe('/results/group/solution')
    // A prefix of a route is not that route.
    expect(land({ view: 'plan' })).toBe('/results/group/solution')
  })

  test('without the results in the menu, opens the input data; without either, stays', () => {
    const noResults = SECTIONS.filter((s) => s.key !== 'results')
    expect(land({ sections: noResults })).toBe('/input-data/group/input')
    expect(land({ sections: [HISTORY, MASTER_DATA] })).toBeNull()
  })

  test('without a solution, never opens a page of the results', () => {
    expect(land({ hasSolution: false })).toBe('/input-data/group/input')
    expect(land({ hasSolution: false, view: 'results-dashboard' })).toBe('/input-data/group/input')
    expect(land({ hasSolution: false, view: 'plan-summary' })).toBe('/plan-summary')
  })

  test('from a page of the execution, stays on it', () => {
    expect(land({ path: '/input-data/group/checks' })).toBeNull()
    expect(land({ path: '/results/group/solution/plan' })).toBeNull()
    expect(land({ path: '/plan-summary', view: 'results' })).toBeNull()
    // Also when the execution just loaded lacks that page (e.g. a checks table it has no rows for).
    expect(land({ path: '/input-data/group/missing' })).toBeNull()
  })

  test('from a page the same for every execution, moves', () => {
    expect(land({ path: '/configuration/plants' })).toBe('/results/group/solution')
    expect(land({ path: '/user-settings' })).toBe('/results/group/solution')
  })
})

describe('useExecutionLanding', () => {
  const routes = [
    '/history-execution',
    '/input-data/group/input',
    '/results/group/solution',
    '/plan-summary',
  ].map((path) => ({ path, component: { template: '<div />' } }))

  async function setup(path = '/history-execution') {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push(path)
    await router.isReady()
    let api!: ReturnType<typeof useExecutionLanding>
    mount(
      defineComponent({
        setup() {
          api = useExecutionLanding()
          return () => h('div')
        },
      }),
      { global: { plugins: [router] } },
    )
    return { api, router }
  }

  const selected = (hasSolution: boolean) => ({ executionId: 'e1', hasSolution: () => hasSolution })

  beforeEach(() => {
    state.sections = SECTIONS
    state.parameters = {}
    state.store = { selectedExecution: selected(true) }
  })

  test('opens the results of the selected execution', async () => {
    const { api, router } = await setup()
    expect(await api.openSelectedExecution()).toBe(true)
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/results/group/solution')
  })

  test('opens the default view of the app config', async () => {
    state.parameters = { executionDefaultView: 'plan-summary' }
    const { api, router } = await setup()
    await api.openSelectedExecution()
    expect(router.currentRoute.value.path).toBe('/plan-summary')
  })

  test('opens the input data of an execution without a solution', async () => {
    state.store = { selectedExecution: selected(false) }
    const { api, router } = await setup()
    await api.openSelectedExecution()
    expect(router.currentRoute.value.path).toBe('/input-data/group/input')
  })

  test('stays on a page of the execution', async () => {
    const { api, router } = await setup('/input-data/group/input')
    expect(await api.openSelectedExecution()).toBe(false)
    expect(router.currentRoute.value.path).toBe('/input-data/group/input')
  })
})
