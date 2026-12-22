/**
 * The data checks and the launch of a new execution as a planner sees them: a file is dropped,
 * the checks run by themselves, what they find is listed and shown in the tables, and the launch
 * panel says what is about to be solved. The draft, the review and the launch panel are the real
 * ones; the HTTP layer the checks go through is a stand-in (`mocks/checksBackend`).
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { defineComponent, h } from 'vue'
import en from '@cornflow-ui/core/plugins/locales/en'

const { store, route, router, snackbar, zones } = vi.hoisted(() => ({
  store: {} as Record<string, any>,
  route: { query: {} as Record<string, string> },
  router: { push: vi.fn() },
  snackbar: vi.fn(),
  /** What an app adds to the zones of the review, by zone. */
  zones: {} as Record<string, any[]>,
}))

vi.mock('@cornflow-ui/core/api/Api', async () => (await import('../mocks/checksBackend')).apiModule)
vi.mock('@cornflow-ui/core/stores/general', async () => {
  const { reactive } = await import('vue')
  const shared = reactive(store)
  return { useGeneralStore: () => shared }
})
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
  onBeforeRouteLeave: () => {},
}))
vi.mock('@cornflow-ui/core/plugins/extensions', () => ({
  getPremiumEtlBackend: () => null,
  getPremiumExternalEtlFlow: () => null,
  getPremiumViewSlots: (view: string, zone: string) => (view === 'create-execution-review' ? (zones[zone] ?? []) : []),
}))
vi.mock('@cornflow-ui/core/services/SnackbarService', () => ({ showSnackbar: snackbar }))
vi.mock('@cornflow-ui/core/services/AuthService', () => ({ default: { getUserId: () => '1' } }))
vi.mock('@cornflow-ui/core/composables/navigation/useExecutionLanding', () => ({
  useExecutionLanding: () => ({ openSelectedExecution: vi.fn(async () => true) }),
}))
vi.mock('@cornflow-ui/core/composables/create-execution/executionDraftStore', () => ({
  draftKey: (schema: string, user: string) => `${schema}:${user}`,
  readExecutionDraft: async () => null,
  writeExecutionDraft: async () => true,
  deleteExecutionDraft: async () => true,
  clearExecutionDrafts: async () => {},
}))

import CreateExecutionView from '@cornflow-ui/core/views/CreateExecutionView.vue'
import { clearLaunchSettings } from '@cornflow-ui/core/composables/create-execution/launchSettingsStore'
import { Instance } from '@/app/models/Instance'
import { backend, CheckRunState } from '../mocks/checksBackend'

// ── The data of the tests: a small rostering and its checks ──────────────────

const instanceSchema = {
  type: 'object',
  properties: {
    parameters: {
      type: 'object',
      title: 'Parameters',
      group: 'Settings',
      properties: {
        horizon: { type: 'integer', title: 'Planning horizon' },
        slot_length: { type: 'integer', title: 'Slot length' },
      },
    },
    employees: {
      type: 'array',
      title: 'Employees',
      group: 'People',
      items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' } } },
    },
    demand: {
      type: 'array',
      title: 'Demand',
      group: 'Demand',
      items: {
        type: 'object',
        properties: {
          day: { type: 'string', title: 'Day' },
          hour: { type: 'integer', title: 'Hour' },
          need: { type: 'integer', title: 'People needed' },
        },
      },
    },
  },
  required: [],
}

const checksSchema = {
  type: 'object',
  properties: {
    idle_employees: {
      type: 'array',
      title: 'Employees without a contract',
      description: 'They cannot be given shifts.',
      items: { type: 'object', properties: { id: { type: 'integer', title: 'Employee' }, name: { type: 'string', title: 'Name' } } },
    },
    short_staff: {
      type: 'array',
      title: 'Demand above the staff',
      description: 'Slots that need more people than there are.',
      is_warning: false,
      target: { table: 'demand', keys: { day: 'date', hour: 'slot' } },
      items: { type: 'object', properties: { date: { type: 'string' }, slot: { type: 'integer' }, missing: { type: 'integer' } } },
    },
    long_horizon: {
      type: 'integer',
      title: 'Long horizon',
      description: 'More than five weeks take long to solve.',
      is_warning: true,
      target: { table: 'parameters', property: 'horizon' },
    },
    odd_slot: {
      type: 'integer',
      title: 'Slot length that does not divide the hour',
      is_warning: false,
    },
  },
}

const DAYS = ['Mon', 'Tue', 'Wed']
const HOURS = [8, 10, 12, 14]
/** Twelve slots that need 1 to 12 people; there are 10. */
const demandRows = () =>
  DAYS.flatMap((day, d) => HOURS.map((hour, h) => ({ day, hour, need: d * HOURS.length + h + 1 })))

const rostering = (more: Record<string, unknown> = {}) => ({
  parameters: { horizon: 4, slot_length: 30 },
  employees: [
    { id: 1, name: 'Ana' },
    { id: 2, name: 'Luis' },
  ],
  demand: demandRows(),
  ...more,
})

/** Data in which the checks find nothing. */
const clean = () => rostering({ demand: demandRows().slice(0, 8) })

/** What the checks of the DAG find in some data. */
function checksOf(data: any): Record<string, unknown> {
  const found: Record<string, unknown> = {}
  const short = (data.demand ?? [])
    .filter((row: any) => row.need > 10)
    .map((row: any) => ({ date: row.day, slot: row.hour, missing: row.need - 10 }))
  if (short.length > 0) found.short_staff = short
  const idle = (data.employees ?? []).filter((row: any) => row.name === 'Luis')
  if (idle.length > 0 && data.parameters?.slot_length !== 30) found.idle_employees = idle
  if (data.parameters?.horizon > 5) found.long_horizon = data.parameters.horizon
  if (60 % (data.parameters?.slot_length ?? 30) !== 0) found.odd_slot = data.parameters.slot_length
  return found
}

function resetStore(parameters: Record<string, any> = {}, checks: Record<string, any> = checksSchema) {
  for (const key of Object.keys(store)) delete store[key]
  const schemas = { instanceSchema, instanceChecksSchema: checks }
  Object.assign(store, {
    appConfig: {
      Instance,
      parameters: {
        schema: 'dag',
        configFields: [],
        configFieldsConfig: { showConfigFieldsStep: false, autoLoadValues: false },
        solverConfig: { showSolverStep: false, defaultSolver: 'mip' },
        etl: { useEtlBackend: false },
        ...parameters,
      },
    },
    schemaConfig: schemas,
    getSchemaConfig: schemas,
    getSchemaName: 'dag',
    getLoadFilterFields: [],
    getExecutionSolvers: ['mip', 'greedy'],
    rawConfigurations: { masterData: {} },
    loadedExecutions: [],
    selectedExecution: null,
    setSelectedExecution: vi.fn(),
    createExecution: vi.fn(async () => ({ id: 'e1' })),
    fetchLoadedExecution: vi.fn(async (id: string) => {
      store.loadedExecutions = [{ executionId: id, name: 'roster', state: 0 }]
    }),
    uploadSolutionData: vi.fn(async () => true),
  })
}

/** The parameters of a DAG whose config schema names one of them, and the app another. */
const withSettings = {
  configFieldsConfig: { showConfigFieldsStep: true, autoLoadValues: false },
  solverConfig: { showSolverStep: true, defaultSolver: 'mip' },
  configFields: [
    { key: 'timeLimit', title: 'configParams.timeLimit', type: 'number', default: 60 },
    {
      key: 'rel_gap',
      title: 'configParams.rel_gap',
      schemaTitle: 'Relative gap',
      description: 'Stop when the plan is this close to the best one.',
      type: 'float',
      default: 0.01,
    },
    { key: 'max_nodes', title: 'configParams.max_nodes', type: 'number', default: 1000 },
  ],
}

const messages = { en: { ...en, configParams: { ...(en as any).configParams, timeLimit: 'Time limit' } } }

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

let wrapper: VueWrapper<any>

const find = (id: string) => wrapper.find(`[data-testid="${id}"]`)
const until = (check: () => void) => vi.waitFor(check, { timeout: 3000, interval: 10 })
const view = () => find('review-view').attributes('data-view')
const gridRows = () => find('data-grid').findAll('tr[data-row-id]')
/** The status of the checks as the header of the review and the launch panel tell it. */
const headerStatus = () => find('review-checks-status').text()
const panelStatus = () => find('checks-status-title').text()
const status = () => find('review-checks-status').attributes('data-status')
const solve = () => find('launch-panel-resolve')
const requests = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', part: string) =>
  backend.made(method).filter((call) => call.includes(part))

function open() {
  wrapper = mount(CreateExecutionView, {
    attachTo: document.body,
    global: {
      plugins: [createI18n({ legacy: false, locale: 'en', messages, missingWarn: false, fallbackWarn: false })],
    },
  })
}

async function drop(data: Record<string, unknown>, name = 'roster.json') {
  await find('data-step').trigger('drop', {
    dataTransfer: { files: [new File([JSON.stringify(data)], name)] },
  })
  await until(() => expect(find('review-tables-list').exists()).toBe(true))
  await flushPromises()
}

/** Opens the screen and drops a file with `data`; the review comes by itself. */
async function review(data: Record<string, unknown> = rostering()) {
  open()
  await flushPromises()
  await drop(data)
}

async function openTable(table: string) {
  await find(`review-table-${table}`).trigger('click')
  await flushPromises()
}

/** Types a value in a setting of the open table and leaves the field. */
async function setSetting(id: string, value: string) {
  const field = find(`setting-${id}-value`)
  const input = field.element.matches('input') ? field : field.find('input')
  await input.setValue(value)
  await input.trigger('change')
  await flushPromises()
}

/** Time goes by: the checks are asked about, run again, or give up. */
async function pass(ms: number) {
  await vi.advanceTimersByTimeAsync(ms)
  await flushPromises()
}

describe('new execution, the data checks and the launch', () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal('localStorage', fakeStorage())
    backend.reset()
    backend.find = checksOf
    for (const key of Object.keys(zones)) delete zones[key]
    resetStore()
    route.query = {}
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    warn.mockRestore()
    document.body.innerHTML = ''
  })

  describe('the checks run by themselves', () => {
    test('they start when the review shows, with no click, and the status is in the header and in the panel', async () => {
      await review(clean())

      expect(requests('POST', '/instance/')).toEqual(['POST /instance/', 'POST /data-check/instance/i1/'])
      await until(() => expect(headerStatus()).toContain('Checks: No issues'))
      expect(panelStatus()).toBe('No issues')
      expect(find('review-findings-note').text()).toBe('The checks found no issues.')
    })

    test('queued, then running: the tables can be opened meanwhile', async () => {
      backend.hold()
      await review()

      expect(headerStatus()).toContain('Checks: Checks queued')
      expect(panelStatus()).toBe('Checks queued')
      expect(find('review-findings-note').text()).toContain('The data is being checked')

      backend.start()
      await pass(1500)
      expect(headerStatus()).toContain('Checks: Checking the data…')
      expect(panelStatus()).toBe('Checking the data…')

      await openTable('employees')
      expect(gridRows()).toHaveLength(2)

      backend.finish()
      await pass(1500)
      expect(headerStatus()).toContain('Checks: 2 errors')
    })

    test('the status is announced when it changes', async () => {
      backend.hold()
      await review(clean())

      const announced = wrapper.find('[data-testid="checks-status"] [role="status"]')
      expect(announced.text()).toContain('Checks queued')
      backend.finish()
      await pass(1500)
      expect(announced.text()).toContain('No issues')
    })

    test('a DAG without checks shows no status and no findings, and checks nothing', async () => {
      resetStore({}, { type: 'object', properties: {} })
      await review()

      expect(find('review-checks-status').exists()).toBe(false)
      expect(find('review-findings').exists()).toBe(false)
      expect(find('checks-status').exists()).toBe(false)
      expect(find('launch-panel-summary-checks').exists()).toBe(false)
      expect(find('launch-panel-note-checks').exists()).toBe(false)
      expect(backend.calls).toEqual([])
    })
  })

  describe('what they found', () => {
    test('errors and warnings are told apart in words, with the title and description of the check and how many rows', async () => {
      await review(rostering({ parameters: { horizon: 4, slot_length: 60 } }))
      await until(() => expect(status()).toBe('errors'))

      expect(headerStatus()).toContain('Checks: 2 errors · 1 warning worth a look')
      expect(panelStatus()).toBe('2 errors · 1 warning worth a look')

      const findings = wrapper.findAll('[data-testid="review-findings"] li')
      expect(findings.map((finding) => finding.attributes('data-kind'))).toEqual(['error', 'warning'])
      expect(findings[0].text()).toContain('Error')
      expect(findings[0].text()).toContain('Demand above the staff')
      expect(findings[0].text()).toContain('Slots that need more people than there are.')
      expect(find('finding-short_staff-count').text()).toBe('2 rows')
      expect(findings[1].text()).toContain('Worth a look')
      expect(findings[1].text()).toContain('Employees without a contract')
      expect(find('finding-idle_employees-count').text()).toBe('1 row')
    })

    test('only warnings: worth a look', async () => {
      await review(rostering({ demand: demandRows().slice(0, 8), parameters: { horizon: 4, slot_length: 60 } }))
      await until(() => expect(status()).toBe('warnings'))

      expect(headerStatus()).toContain('Checks: 1 warning worth a look')
      expect(panelStatus()).toBe('1 warning worth a look')
    })

    test('"Show the rows" opens the table with only those rows, marked, and a bar that clears it', async () => {
      await review()
      await until(() => expect(status()).toBe('errors'))

      await find('finding-short_staff-show').trigger('click')
      await flushPromises()

      expect(find('review-shown-table').text()).toContain('Demand')
      expect(find('review-finding-bar').text()).toContain('2 rows with this finding:')
      expect(find('review-finding-bar').text()).toContain('Demand above the staff')
      await until(() => expect(gridRows()).toHaveLength(2))
      expect(gridRows().map((row) => row.find('td[data-column="need"]').text())).toEqual(['11', '12'])
      expect(gridRows().every((row) => row.find('.data-grid__mark.is-danger').exists())).toBe(true)
      expect(find('data-table-count').text()).toBe('2 of 12 rows')

      await find('review-finding-clear').trigger('click')
      await flushPromises()
      expect(find('review-finding-bar').exists()).toBe(false)
      await until(() => expect(gridRows()).toHaveLength(12))
      expect(find('data-table-count').text()).toBe('12 rows')
      expect(wrapper.find('.data-grid__mark.is-danger').exists()).toBe(false)
    })

    test('a table with a finding says so in the list of tables', async () => {
      await review()
      await until(() => expect(status()).toBe('errors'))

      expect(find('review-table-demand-finding').text()).toContain('2')
      expect(find('review-table-demand-finding').text()).toContain('rows with errors')
      expect(find('review-table-employees-finding').exists()).toBe(false)
    })

    test('a finding about a setting marks it in the settings list', async () => {
      await review(rostering({ demand: demandRows().slice(0, 8), parameters: { horizon: 8, slot_length: 30 } }))
      await until(() => expect(status()).toBe('warnings'))

      expect(find('finding-long_horizon-count').text()).toBe('Value: 8')
      await find('finding-long_horizon-show').trigger('click')
      await flushPromises()

      expect(find('review-shown-table').text()).toContain('Parameters')
      expect(find('setting-horizon-finding').text()).toContain('Worth a look')
      expect(find('setting-horizon-finding').text()).toContain('Long horizon')
      expect(find('setting-slot_length-finding').exists()).toBe(false)
      expect(find('review-finding-bar').text()).toContain('1 setting with this finding:')

      await find('review-finding-clear').trigger('click')
      expect(find('setting-horizon-finding').exists()).toBe(false)
    })

    test('a finding that names no table opens none: its rows show in place', async () => {
      await review(rostering({ demand: demandRows().slice(0, 8), parameters: { horizon: 4, slot_length: 60 } }))
      await until(() => expect(status()).toBe('warnings'))

      expect(find('finding-idle_employees-show').exists()).toBe(false)
      await find('finding-idle_employees-toggle').trigger('click')

      expect(view()).toBe('overview')
      const rows = find('finding-idle_employees-rows')
      expect(rows.findAll('th').map((th) => th.text())).toEqual(['Employee', 'Name'])
      expect(rows.findAll('tbody tr').map((tr) => tr.text())).toEqual(['2Luis'])
    })

    test('a check that returns one value is a finding with that value', async () => {
      await review(rostering({ demand: demandRows().slice(0, 8), parameters: { horizon: 4, slot_length: 45 } }))
      await until(() => expect(status()).toBe('errors'))

      const finding = find('finding-odd_slot')
      expect(finding.attributes('data-kind')).toBe('error')
      expect(finding.text()).toContain('Slot length that does not divide the hour')
      expect(find('finding-odd_slot-count').text()).toBe('Value: 45')
      expect(find('finding-odd_slot-show').exists()).toBe(false)
    })
  })

  describe('when the data changes', () => {
    test('an edit marks them out of date, and they run again by themselves after a pause', async () => {
      await review(clean())
      await until(() => expect(status()).toBe('ok'))

      await openTable('parameters')
      await setSetting('horizon', '8')

      expect(headerStatus()).toContain('Checks: Out of date')
      expect(panelStatus()).toBe('Out of date')
      await pass(1000)
      expect(status()).toBe('stale')
      expect(requests('POST', '/data-check/')).toHaveLength(1)

      await pass(1100)
      await until(() => expect(status()).toBe('warnings'))
      expect(headerStatus()).toContain('Checks: 1 warning worth a look')
      expect(requests('POST', '/data-check/')).toHaveLength(2)
    })

    test('"Check again" runs them at once', async () => {
      await review(clean())
      await until(() => expect(status()).toBe('ok'))
      await openTable('parameters')
      await setSetting('horizon', '8')
      expect(status()).toBe('stale')

      await find('review-checks-run').trigger('click')
      await until(() => expect(status()).toBe('warnings'))
      expect(requests('POST', '/data-check/')).toHaveLength(2)

      // And not once more when the pause is over
      await pass(2500)
      expect(requests('POST', '/data-check/')).toHaveLength(2)
    })

    test('what an old run found is never shown for the new data', async () => {
      // The answer of the first run is on its way while the user edits
      const release = backend.defer('/data/')
      await review()
      await openTable('parameters')
      await setSetting('horizon', '8')
      expect(status()).toBe('stale')

      release()
      await flushPromises()
      expect(status()).toBe('stale')
      expect(headerStatus()).not.toContain('error')

      await pass(2100)
      await until(() => expect(status()).toBe('errors'))
      expect(headerStatus()).toContain('Checks: 2 errors · 1 warning worth a look')
    })

    test('a draft has one temporary instance: created once, updated after, deleted when the data is started over', async () => {
      await review(clean())
      await until(() => expect(status()).toBe('ok'))
      await openTable('parameters')
      await setSetting('horizon', '8')
      await pass(2100)
      await until(() => expect(status()).toBe('warnings'))
      await setSetting('horizon', '9')
      await pass(2100)
      await until(() => expect(requests('POST', '/data-check/')).toHaveLength(3))

      expect(requests('POST', '/instance/').filter((call) => call === 'POST /instance/')).toHaveLength(1)
      expect(backend.made('PUT')).toEqual(['PUT /instance/i1/', 'PUT /instance/i1/'])
      expect(backend.instances.get('i1')?.data.parameters.horizon).toBe(9)
      expect(backend.deleted).toEqual([])

      await find('create-execution-change-files').trigger('click')
      await flushPromises()
      await find('create-execution-start-over').trigger('click')
      await flushPromises()
      document.body.querySelector<HTMLElement>('[data-testid="create-execution-start-over-confirm"]')!.click()
      await until(() => expect(backend.deleted).toEqual(['i1']))
      expect(find('review-checks-status').exists()).toBe(false)
    })

    test('other files replace the instance of the first ones', async () => {
      await review(clean())
      await until(() => expect(status()).toBe('ok'))

      await find('create-execution-change-files').trigger('click')
      await flushPromises()
      await find('create-execution-start-over').trigger('click')
      await flushPromises()
      document.body.querySelector<HTMLElement>('[data-testid="create-execution-start-over-confirm"]')!.click()
      await until(() => expect(backend.deleted).toEqual(['i1']))
      await drop(rostering(), 'other.json')

      await until(() => expect(status()).toBe('errors'))
      expect([...backend.instances.keys()]).toEqual(['i2'])
    })

    test('closing the tab deletes it, and the checks run again if the browser brings the page back', async () => {
      await review(clean())
      await until(() => expect(status()).toBe('ok'))

      window.dispatchEvent(new Event('pagehide'))
      await until(() => expect(backend.deleted).toEqual(['i1']))

      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
      await until(() => expect([...backend.instances.keys()]).toEqual(['i2']))
      await until(() => expect(status()).toBe('ok'))
    })

    test('leaving the page without launching deletes it', async () => {
      await review(clean())
      await until(() => expect(status()).toBe('ok'))

      wrapper.unmount()
      await flushPromises()
      expect(backend.deleted).toEqual(['i1'])
    })
  })

  describe('when they cannot run', () => {
    test('a run that fails says so and can be run again; the rest of the page keeps working', async () => {
      backend.endState = CheckRunState.ERROR
      await review()
      await until(() => expect(status()).toBe('failed'))

      expect(headerStatus()).toContain('Checks: The checks could not run')
      expect(panelStatus()).toBe('The checks could not run')
      await openTable('employees')
      expect(gridRows()).toHaveLength(2)
      expect(solve().attributes('disabled')).toBeUndefined()

      backend.endState = CheckRunState.SOLVED
      await find('review-checks-run').trigger('click')
      await until(() => expect(status()).toBe('errors'))
    })

    test('the backend refusing the data says why', async () => {
      backend.createStatus = 400
      await review()
      await until(() => expect(status()).toBe('failed'))

      expect(find('checks-status').text()).toContain('The data is not valid')
    })

    test('past the time limit it stops waiting, says so and offers to run again', async () => {
      backend.hold()
      await review()
      expect(status()).toBe('queued')

      await pass(89_000)
      expect(status()).toBe('queued')
      await pass(1_500)
      expect(headerStatus()).toContain('Checks: The checks are taking too long')
      expect(panelStatus()).toBe('The checks are taking too long')

      // What the slow run says later is not shown
      backend.finish()
      await pass(3_000)
      expect(status()).toBe('timeout')

      await openTable('employees')
      expect(gridRows()).toHaveLength(2)

      backend.held = false
      await find('review-checks-run').trigger('click')
      await until(() => expect(status()).toBe('errors'))
    })
  })

  describe('the launch panel', () => {
    test('the name is proposed from the file and can be changed', async () => {
      await review(clean())

      const name = find('launch-panel-name')
      expect((name.element as HTMLInputElement).value).toBe('Roster')
      expect(wrapper.text()).toContain('Proposed from the data. You can change it.')

      await name.setValue('Week 43')
      expect((name.element as HTMLInputElement).value).toBe('Week 43')
      expect(wrapper.text()).not.toContain('Proposed from the data.')
    })

    test('above the button: the data, the checks and the solver', async () => {
      resetStore(withSettings)
      await review()
      await until(() => expect(status()).toBe('errors'))

      expect(find('launch-panel-summary-data').text()).toBe('Data3 tables · 15 rows')
      expect(find('launch-panel-summary-checks').text()).toBe('Checks2 errors')
      expect(find('launch-panel-summary-solver').text()).toBe('Solvermip · up to 60 sec')
    })

    test('a setting is named by the app, else by the config schema, else by its key in words; the schema is its help', async () => {
      resetStore(withSettings)
      await review(clean())

      // The settings with a default and the solver are folded
      expect(find('parameter-rel_gap').exists()).toBe(false)
      await find('parameters-advanced').trigger('click')

      expect(find('parameter-timeLimit').find('label').text()).toBe('Time limit')
      expect(find('parameter-rel_gap').find('label').text()).toBe('Relative gap')
      expect(find('parameter-rel_gap').text()).toContain('Stop when the plan is this close to the best one.')
      expect(find('parameter-max_nodes').find('label').text()).toBe('Max nodes')
      expect(find('launch-panel').text()).not.toContain('configParams.')
    })

    describe('errors of the checks', () => {
      test('where the app blocks on them, Solve is off, says why, and the reason opens the findings', async () => {
        resetStore({ enableBlockAdvanceOnCheckErrors: true })
        await review()
        await until(() => expect(status()).toBe('errors'))

        expect(solve().attributes('disabled')).toBeDefined()
        const reason = find('launch-panel-missing').find('button')
        expect(reason.text()).toContain('2 errors in the checks')

        await openTable('employees')
        expect(find('review-findings').exists()).toBe(false)
        await reason.trigger('click')
        await flushPromises()
        expect(view()).toBe('overview')
        expect(find('finding-short_staff').isVisible()).toBe(true)
      })

      test('where it does not, Solve stays on', async () => {
        await review()
        await until(() => expect(status()).toBe('errors'))

        expect(solve().attributes('disabled')).toBeUndefined()
        expect(find('launch-panel-missing').exists()).toBe(false)
      })

      test('warnings never stop it', async () => {
        resetStore({ enableBlockAdvanceOnCheckErrors: true })
        await review(rostering({ demand: demandRows().slice(0, 8), parameters: { horizon: 8, slot_length: 30 } }))
        await until(() => expect(status()).toBe('warnings'))

        expect(solve().attributes('disabled')).toBeUndefined()
      })

      test('checks still to come never stop it: the solve starts without waiting for them', async () => {
        resetStore({ enableBlockAdvanceOnCheckErrors: true })
        backend.hold()
        await review()

        expect(status()).toBe('queued')
        expect(solve().attributes('disabled')).toBeUndefined()
        expect(find('launch-panel-note-checks').text()).toBe('The solve starts without waiting for the checks.')

        backend.start()
        await pass(1500)
        expect(status()).toBe('running')
        expect(solve().attributes('disabled')).toBeUndefined()
        expect(find('launch-panel-note-checks').exists()).toBe(true)

        // Too slow: neither
        await pass(90_000)
        expect(status()).toBe('timeout')
        expect(solve().attributes('disabled')).toBeUndefined()
        expect(find('launch-panel-note-checks').text()).toBe('The solve starts without waiting for the checks.')
      })

      test('errors of the data before an edit do not stop it either', async () => {
        resetStore({ enableBlockAdvanceOnCheckErrors: true })
        await review()
        await until(() => expect(status()).toBe('errors'))
        expect(solve().attributes('disabled')).toBeDefined()

        await openTable('parameters')
        await setSetting('horizon', '5')
        expect(status()).toBe('stale')
        expect(solve().attributes('disabled')).toBeUndefined()
      })
    })

    describe('Solve', () => {
      test('the execution takes the instance that was checked, and the screen says where it goes on', async () => {
        await review(clean())
        await until(() => expect(status()).toBe('ok'))

        await solve().trigger('click')
        await until(() => expect(find('launch-result').exists()).toBe(true))

        expect(store.createExecution).toHaveBeenCalledWith(expect.objectContaining({ instance: { id: 'i1' } }), '')
        expect(find('launch-result').text()).toContain('the execution goes on in the history')
        expect(backend.deleted).toEqual([])
        expect(requests('POST', '/instance/').filter((call) => call === 'POST /instance/')).toHaveLength(1)

        // It is the execution's now: leaving does not delete it
        wrapper.unmount()
        await flushPromises()
        expect(backend.deleted).toEqual([])
      })

      test('launched with data the checks have not seen, their instance is deleted', async () => {
        await review(clean())
        await until(() => expect(status()).toBe('ok'))
        await openTable('parameters')
        await setSetting('horizon', '8')

        await solve().trigger('click')
        await until(() => expect(find('launch-result').exists()).toBe(true))

        const [launched] = store.createExecution.mock.calls[0]
        expect(launched.instance.id).toBeFalsy()
        expect(launched.instance.data.parameters.horizon).toBe(8)
        await until(() => expect(backend.deleted).toEqual(['i1']))
      })
    })

    describe('the settings of the last launch', () => {
      const setGap = async (value: string) => {
        await find('parameters-advanced').trigger('click')
        const input = find('parameter-rel_gap').find('input')
        await input.setValue(value)
        await input.trigger('change')
        await flushPromises()
      }
      const gap = () => (find('parameter-rel_gap').find('input').element as HTMLInputElement).value

      async function launchWithGap(value: string) {
        await review(clean())
        await setGap(value)
        await solve().trigger('click')
        await until(() => expect(find('launch-result').exists()).toBe(true))
        wrapper.unmount()
      }

      test('the next execution starts from them and says so, with a way back to the defaults', async () => {
        resetStore(withSettings)
        await launchWithGap('0.05')

        resetStore(withSettings)
        await review(clean())
        expect(find('launch-panel-last-settings').text()).toContain('From your last launch.')
        await find('parameters-advanced').trigger('click')
        expect(gap()).toBe('0.05')

        await find('launch-panel-defaults').trigger('click')
        expect(gap()).toBe('0.01')
        expect(find('launch-panel-last-settings').exists()).toBe(false)
      })

      test('a first launch, or one with the defaults, says nothing', async () => {
        resetStore(withSettings)
        await review(clean())
        expect(find('launch-panel-last-settings').exists()).toBe(false)
      })

      test('signing out forgets them', async () => {
        resetStore(withSettings)
        await launchWithGap('0.05')

        clearLaunchSettings()

        resetStore(withSettings)
        await review(clean())
        expect(find('launch-panel-last-settings').exists()).toBe(false)
        await find('parameters-advanced').trigger('click')
        expect(gap()).toBe('0.01')
      })
    })
  })

  describe('what an app adds', () => {
    const FindingAction = defineComponent({
      props: ['finding', 'draft'],
      setup: (props) => () =>
        h(
          'button',
          { 'data-testid': `app-action-${props.finding.key}`, onClick: () => props.draft.setName(`About ${props.finding.title}`) },
          `Ask about ${props.finding.key} (${props.finding.isWarning ? 'warning' : 'error'}, ${props.finding.target?.table ?? 'no table'}, ${JSON.stringify(props.finding.target?.rowKeys ?? [])})`,
        ),
    })
    const HeaderAction = defineComponent({
      props: ['findings', 'draft'],
      setup: (props) => () =>
        h('span', { 'data-testid': 'app-header-action' }, `${props.findings.length} findings, ${props.draft.checks.status}`),
    })

    test('with no extension there is nothing', async () => {
      await review()
      await until(() => expect(status()).toBe('errors'))
      expect(wrapper.find('[data-testid^="app-"]').exists()).toBe(false)
    })

    test('an action on a finding gets the finding and the draft; one in the header, the findings', async () => {
      zones['finding-actions'] = [{ view: 'create-execution-review', zone: 'finding-actions', component: FindingAction }]
      zones['header-actions'] = [{ view: 'create-execution-review', zone: 'header-actions', component: HeaderAction }]
      await review()
      await until(() => expect(status()).toBe('errors'))

      expect(find('app-header-action').text()).toBe('1 findings, errors')
      const action = find('app-action-short_staff')
      expect(action.text()).toBe(
        'Ask about short_staff (error, demand, [{"day":"Wed","hour":12},{"day":"Wed","hour":14}])',
      )

      await action.trigger('click')
      expect((find('launch-panel-name').element as HTMLInputElement).value).toBe('About Demand above the staff')
    })
  })
})
