/**
 * The new-execution screen driven as a planner does: files are dropped, the screen says what it
 * understood, and the planner goes on to review and launch. The draft and the file reading are
 * the real ones; the tables of the review and the launch panel are stand-ins.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@cornflow-ui/core/plugins/locales/en'

const { store, route, router, guard, snackbar, drafts } = vi.hoisted(() => ({
  store: {} as Record<string, any>,
  route: { query: {} as Record<string, string> },
  router: { push: vi.fn() },
  guard: { leave: null as null | ((to: any, from: any, next: any) => void) },
  snackbar: vi.fn(),
  drafts: new Map<string, any>(),
}))

vi.mock('@cornflow-ui/core/stores/general', async () => {
  const { reactive } = await import('vue')
  const shared = reactive(store)
  return { useGeneralStore: () => shared }
})
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
  onBeforeRouteLeave: (fn: any) => (guard.leave = fn),
}))
vi.mock('@cornflow-ui/core/plugins/extensions', () => ({
  getPremiumEtlBackend: () => null,
  getPremiumExternalEtlFlow: () => null,
}))
vi.mock('@cornflow-ui/core/services/SnackbarService', () => ({ showSnackbar: snackbar }))
vi.mock('@cornflow-ui/core/services/AuthService', () => ({ default: { getUserId: () => '1' } }))
vi.mock('@cornflow-ui/core/composables/navigation/useExecutionLanding', () => ({
  useExecutionLanding: () => ({ openSelectedExecution: vi.fn(async () => true) }),
}))
vi.mock('@cornflow-ui/core/composables/create-execution/executionDraftStore', () => ({
  draftKey: (schema: string, user: string) => `${schema}:${user}`,
  readExecutionDraft: async (key: string) => drafts.get(key) ?? null,
  writeExecutionDraft: async (key: string, draft: any) => {
    // IndexedDB clones files as they are; jsdom's File does not survive structuredClone
    drafts.set(key, { ...structuredClone({ ...draft, files: [] }), files: [...draft.files] })
    return true
  },
  deleteExecutionDraft: async (key: string) => drafts.delete(key),
  clearExecutionDrafts: async () => drafts.clear(),
}))

import CreateExecutionView from '@cornflow-ui/core/views/CreateExecutionView.vue'
import CoreSelect from '@cornflow-ui/core/components/core/CoreSelect.vue'
import { Instance } from '@/app/models/Instance'

const table = (title: string, columns: string[]) => ({
  type: 'array',
  title,
  items: { type: 'object', properties: Object.fromEntries(columns.map((c) => [c, {}])) },
})

const instanceSchema = {
  type: 'object',
  properties: {
    lines: table('Lines', ['id', 'cap']),
    orders: table('Orders', ['product', 'qty']),
    holidays: table('Holidays', ['day']),
  },
  required: ['lines', 'orders'],
}

function resetStore(parameters: Record<string, any> = {}) {
  for (const key of Object.keys(store)) delete store[key]
  const schemas = { instanceSchema, instanceChecksSchema: { properties: {} } }
  Object.assign(store, {
    appConfig: {
      Instance,
      parameters: {
        schema: 'dag',
        configFields: [],
        configFieldsConfig: { showConfigFieldsStep: false, autoLoadValues: false },
        solverConfig: { showSolverStep: false, defaultSolver: 'mip' },
        etl: { useEtlBackend: false },
        newExecutionLayout: 'steps',
        ...parameters,
      },
    },
    schemaConfig: schemas,
    getSchemaConfig: schemas,
    getSchemaName: 'dag',
    getLoadFilterFields: [],
    getExecutionSolvers: ['mip'],
    rawConfigurations: { masterData: {} },
    loadedExecutions: [],
    selectedExecution: null,
    setSelectedExecution: vi.fn(),
  })
}

const stubs = {
  LaunchPanel: {
    name: 'LaunchPanel',
    props: ['draft', 'collapsed', 'collapsible'],
    template: '<aside data-testid="launch-panel" />',
  },
  CreateExecutionReviewInstance: { template: '<div data-testid="review-tables" />' },
}

let wrapper: VueWrapper<any>

async function openScreen() {
  wrapper = mount(CreateExecutionView, {
    attachTo: document.body,
    global: {
      plugins: [
        createI18n({ legacy: false, locale: 'en', messages: { en }, missingWarn: false, fallbackWarn: false }),
      ],
      stubs,
    },
  })
  await flushPromises()
  return wrapper
}

const json = (name: string, data: unknown) => new File([JSON.stringify(data)], name)
const csv = (name: string, text: string) => new File([text], name)

const linesCsv = () => csv('lines.csv', 'id,cap\nL1,10\nL2,20\n')
const ordersCsv = () => csv('orders.csv', 'product,qty\nP1,5\n')
const complete = () =>
  json('plan.json', {
    lines: [{ id: 'L1', cap: 10 }, { id: 'L2', cap: 20 }],
    orders: [{ product: 'P1', qty: 5 }],
  })

const find = (id: string) => wrapper.find(`[data-testid="${id}"]`)
const inBody = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const shown = (id: string) => find(id).exists() && find(id).isVisible()
const step = () => find('data-card').attributes('data-step')
const meta = () => find('review-step-meta').text()

/** Drops files on the data step, or on the page where the step is not on screen. */
async function drop(...files: File[]) {
  const target = find('data-step').exists() ? find('data-step') : find('create-execution-view')
  await target.trigger('drop', { dataTransfer: { files } })
}

const until = (check: () => void) => vi.waitFor(check, { timeout: 3000, interval: 10 })
const untilStep = (name: string) => until(() => expect(step()).toBe(name))
/** The files were read and the data step has something to say about them. */
const untilListed = () => until(() => expect(find('data-step-list').exists()).toBe(true))

async function continueToReview() {
  expect(find('create-execution-next').attributes('disabled')).toBeUndefined()
  await find('create-execution-next').trigger('click')
  await untilStep('review')
}

describe('new execution, guided', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetStore()
    drafts.clear()
    route.query = {}
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    })
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  describe('a file that matches the tables', () => {
    test('goes to the review by itself, with the focus on its heading and what was read said aloud', async () => {
      await openScreen()
      expect(step()).toBe('data')
      expect(find('data-card-load').exists()).toBe(false)

      await drop(complete())
      await untilStep('review')

      expect(meta()).toContain('2 tables')
      expect(meta()).toContain('3 rows')
      await until(() => expect(document.activeElement?.textContent).toContain('Review'))
      expect(document.activeElement?.tagName).toBe('H2')
      const announcement = find('create-execution-announcement')
      expect(announcement.attributes('aria-live')).toBe('polite')
      expect(announcement.text()).toBe('2 tables, 3 rows read')
    })

    test('launch is one click from the review, and the steps are buttons that say where you are', async () => {
      await openScreen()
      await drop(complete())
      await untilStep('review')

      const current = find('execution-step-review')
      expect(current.element.tagName).toBe('BUTTON')
      expect(current.attributes('aria-current')).toBe('step')
      expect(find('execution-step-launch').attributes('aria-current')).toBeUndefined()
      expect(shown('launch-panel')).toBe(false)

      await find('create-execution-next').trigger('click')

      expect(step()).toBe('launch')
      expect(shown('launch-panel')).toBe(true)
      expect(find('execution-step-launch').attributes('aria-current')).toBe('step')
    })

    test('two files with different tables are put together without asking', async () => {
      await openScreen()

      await drop(linesCsv(), ordersCsv())
      await untilStep('review')

      expect(meta()).toContain('2 tables')
      expect(meta()).toContain('3 rows')
    })

    test('a table that is not required can be missing; the data step says which', async () => {
      await openScreen()
      await drop(complete())
      await untilStep('review')

      await find('execution-step-data').trigger('click')

      expect(find('data-step-missing-optional').text()).toContain('Holidays')
      expect(find('data-step-missing-required').exists()).toBe(false)
      const sources = wrapper.findAll('[data-testid="data-step-source"]')
      expect(sources).toHaveLength(1)
      expect(sources[0].text()).toContain('plan.json')
      expect(sources[0].text()).toContain('Lines')
    })
  })

  describe('data the planner has to look at', () => {
    test('a table under another name is listed with the table it looks like, and one click matches it', async () => {
      await openScreen()
      await drop(json('plan.json', { Lineas: [{ id: 'L1', cap: 10 }], orders: [{ product: 'P1', qty: 5 }] }))
      await untilListed()

      expect(step()).toBe('data')
      const unmatched = wrapper.find('[data-testid="data-step-source"][data-status="unmatched"]')
      expect(unmatched.text()).toContain('Lineas')
      expect(unmatched.text()).toContain('Lines')
      expect(find('create-execution-next').attributes('disabled')).toBeDefined()

      await find('data-step-use-suggestion').trigger('click')
      await until(() =>
        expect(wrapper.find('[data-testid="data-step-source"][data-status="matched-by-user"]').exists()).toBe(true),
      )

      await continueToReview()
      expect(meta()).toContain('2 tables')
    })

    test('another table can be picked for a sheet, also for one that was left out', async () => {
      await openScreen()
      await drop(
        json('plan.json', {
          Lineas: [{ id: 'L1', cap: 10 }],
          lines: [{ id: 'L9', cap: 1 }],
          orders: [{ product: 'P1', qty: 5 }],
        }),
      )
      await untilListed()

      wrapper
        .findAll('[data-testid="data-step-source"]')
        .find((row) => row.text().includes('Lineas'))!
        .findComponent(CoreSelect)
        .vm.$emit('update:modelValue', 'holidays')
      await until(() =>
        expect(wrapper.find('[data-testid="data-step-source"][data-status="matched-by-user"]').exists()).toBe(true),
      )

      await continueToReview()
      expect(meta()).toContain('3 tables')
    })

    test('what is not a table is listed as left out', async () => {
      await openScreen()
      await drop(json('plan.json', { notes: [{ text: 'call Ana' }], lines: [{ id: 'L1', cap: 1 }], orders: [] }))
      await untilListed()

      const leftOut = wrapper.find('[data-testid="data-step-source"][data-status="left-out"]')
      expect(leftOut.text()).toContain('notes')
      expect(leftOut.text()).toContain('Left out')

      await continueToReview()
      expect(meta()).toContain('2 tables')
    })

    test('a required table that is missing keeps the step open until a file brings it', async () => {
      await openScreen()
      await drop(linesCsv())
      await untilListed()

      expect(step()).toBe('data')
      expect(find('data-step-missing-required').text()).toContain('Orders')
      expect(wrapper.find('[data-testid="data-step-source"]').text()).toContain('lines.csv')
      expect(find('create-execution-next').attributes('disabled')).toBeDefined()
      expect(find('data-step-more').text()).toContain('missing tables')

      await drop(ordersCsv())
      await untilStep('review')

      expect(inBody('create-execution-files-add')).toBeNull()
      expect(meta()).toContain('2 tables')
    })

    test('a file that cannot be read is listed with the reason and does not lose the others', async () => {
      await openScreen()
      await drop(complete(), new File(['{ not json'], 'holidays.json'))
      await untilListed()

      expect(step()).toBe('data')
      const bad = find('data-step-unreadable')
      expect(bad.text()).toContain('holidays.json')
      expect(bad.text()).toContain('Could not be read')
      expect(wrapper.find('[data-testid="data-step-source"]').text()).toContain('plan.json')
      expect(find('create-execution-next').attributes('disabled')).toBeDefined()

      await bad.find('button').trigger('click')
      await until(() => expect(find('data-step-unreadable').exists()).toBe(false))
      await until(() => expect(step() === 'review' || !find('create-execution-next').attributes('disabled')).toBe(true))
    })

    test('data that does not follow the schema is listed with what is wrong', async () => {
      await openScreen()
      await drop(json('plan.json', { lines: 'none', orders: [] }))

      await until(() => expect(find('data-card-errors').exists()).toBe(true))
      expect(step()).toBe('data')
      expect(find('data-card-errors').text()).toContain('Lines')
    })
  })

  describe('the same table in two files', () => {
    const moreJson = () =>
      json('more.json', {
        lines: [{ id: 'L3', cap: 30 }, { id: 'L4', cap: 40 }, { id: 'L5', cap: 50 }],
        orders: [{ product: 'P1', qty: 5 }],
      })

    async function openWithBoth() {
      await openScreen()
      await drop(linesCsv(), moreJson())
      await until(() => expect(find('data-step-conflict').exists()).toBe(true))
      return find('data-step-conflict').findAll('[role="radio"]')
    }

    test('stops at the data step and joins the rows unless told otherwise', async () => {
      const options = await openWithBoth()

      expect(step()).toBe('data')
      expect(options.map((o) => o.text())).toEqual([
        'Join the rows (2 + 3)',
        'Use only lines.csv',
        'Use only more.json › lines',
      ])
      expect(options[0].attributes('aria-checked')).toBe('true')

      await continueToReview()
      expect(meta()).toContain('6 rows')
    })

    test.each([
      [1, '3 rows'],
      [2, '4 rows'],
    ])('using only one of them takes its rows (option %i)', async (index, rows) => {
      const options = await openWithBoth()

      await options[index].trigger('click')
      await until(() =>
        expect(find('data-step-conflict').findAll('[role="radio"]')[index].attributes('aria-checked')).toBe('true'),
      )

      await continueToReview()
      expect(meta()).toContain(rows)
    })
  })

  describe('changing the files', () => {
    async function pick(...files: File[]) {
      await find('create-execution-change-files').trigger('click')
      const input = find('data-card-file-input')
      Object.defineProperty(input.element, 'files', { value: files, configurable: true })
      await input.trigger('change')
    }

    test('from the review, new files can replace the ones there are', async () => {
      await openScreen()
      await drop(complete())
      await untilStep('review')

      await pick(json('other.json', { lines: [{ id: 'L1', cap: 1 }], orders: [] }))
      await until(() => expect(inBody('create-execution-files-replace')).not.toBeNull())
      inBody('create-execution-files-replace')!.click()

      await until(() => expect(meta()).toContain('1 rows'))
      expect(step()).toBe('review')
    })

    test('or be added to them', async () => {
      await openScreen()
      await drop(complete())
      await untilStep('review')
      await find('create-execution-next').trigger('click')
      expect(step()).toBe('launch')

      await pick(csv('holidays.csv', 'day\n2026-12-25\n'))
      await until(() => expect(inBody('create-execution-files-add')).not.toBeNull())
      inBody('create-execution-files-add')!.click()

      await untilStep('review')
      await until(() => expect(meta()).toContain('3 tables'))
    })
  })

  describe('the draft', () => {
    test('is kept while working and offered again when the screen is opened anew', async () => {
      await openScreen()
      await drop(complete())
      await untilStep('review')
      await until(() => expect(drafts.size).toBe(1))
      wrapper.unmount()

      await openScreen()
      expect(step()).toBe('data')
      expect(find('draft-banner').exists()).toBe(true)

      await find('draft-banner-resume').trigger('click')
      await untilStep('review')
      expect(meta()).toContain('3 rows')
    })
  })

  describe('the two layouts', () => {
    test('on one page, the launch panel is next to the data from the start and there are no steps', async () => {
      resetStore({ newExecutionLayout: 'panel' })
      await openScreen()

      expect(find('execution-steps').exists()).toBe(false)
      expect(find('create-execution-layout-switch').exists()).toBe(false)
      expect(shown('launch-panel')).toBe(true)
      expect(step()).toBe('data')

      await drop(complete())
      await untilStep('review')

      expect(shown('launch-panel')).toBe(true)
      expect(meta()).toContain('3 rows')
    })

    test('on one page, the data area shows what needs the planner before the tables', async () => {
      resetStore({ newExecutionLayout: 'panel' })
      await openScreen()

      await drop(linesCsv())
      await untilListed()

      expect(step()).toBe('data')
      expect(find('data-step-missing-required').text()).toContain('Orders')
      expect(shown('launch-panel')).toBe(true)
    })

    test('one page is the layout of an app that sets none', async () => {
      resetStore({ newExecutionLayout: undefined })
      await openScreen()

      expect(find('create-execution-view').attributes('data-layout')).toBe('panel')
    })

    test('the switch changes the layout on the spot, keeps the data and is remembered', async () => {
      resetStore({ newExecutionLayout: 'panel', enableNewExecutionLayoutSwitch: true })
      await openScreen()
      await drop(complete())
      await untilStep('review')

      const option = (value: string) => find('create-execution-layout-switch').find(`[data-value="${value}"]`)
      expect(option('steps').text()).toBe('Steps')
      expect(option('panel').text()).toBe('One page')

      await option('steps').trigger('click')

      expect(find('execution-steps').exists()).toBe(true)
      expect(step()).toBe('review')
      expect(meta()).toContain('3 rows')
      expect(shown('launch-panel')).toBe(false)

      await find('execution-step-launch').trigger('click')
      expect(shown('launch-panel')).toBe(true)

      await option('panel').trigger('click')
      expect(find('execution-steps').exists()).toBe(false)
      expect(shown('launch-panel')).toBe(true)
      expect(shown('review-step')).toBe(true)
      expect(meta()).toContain('3 rows')

      await option('steps').trigger('click')
      wrapper.unmount()
      await openScreen()
      expect(find('create-execution-view').attributes('data-layout')).toBe('steps')
    })
  })
})
