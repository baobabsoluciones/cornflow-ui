/**
 * The review of a new execution as a planner sees it: a file is dropped and the screen shows what
 * was read, the tables in their groups and each table in the view that suits it. The draft, the
 * file reading and the tables are the real ones; the launch panel is a stand-in that shows how
 * many edits wait. This DAG has no data checks: they are in CreateExecutionChecks.spec.ts.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@cornflow-ui/core/plugins/locales/en'

const { store, route, router, snackbar, drafts } = vi.hoisted(() => ({
  drafts: new Map<string, any>(),
  store: {} as Record<string, any>,
  route: { query: {} as Record<string, string> },
  router: { push: vi.fn() },
  snackbar: vi.fn(),
}))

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
  getPremiumViewSlots: () => [],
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
import { Instance } from '@/app/models/Instance'

// ── The data of the tests: a small rostering ─────────────────────────────────

const number = (title?: string, more: Record<string, unknown> = {}) => ({ type: 'number', ...(title ? { title } : {}), ...more })
const settingsGroup = { en: 'Settings', es: 'Ajustes' }
const manyKeys = (prefix: string) =>
  Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${prefix}${i + 1}`, number(`${prefix} ${i + 1}`)]))
const manyValues = (prefix: string) =>
  Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${prefix}${i + 1}`, i + 1]))

const rosteringSchema = {
  type: 'object',
  properties: {
    parameters: {
      type: 'object',
      title: 'PARAMETERS',
      description: 'How the plan is built.',
      group: settingsGroup,
      properties: {
        horizon: { type: 'integer', title: 'PLANNING HORIZON', description: 'Weeks to plan.', unit: 'weeks' },
        min_rest: number(),
        site: { type: 'string', title: 'Site' },
      },
    },
    penalties: { type: 'object', title: 'Penalties', group: settingsGroup, properties: manyKeys('penalty') },
    limits: { type: 'object', title: 'Limits', group: settingsGroup, view: 'form', properties: manyKeys('limit') },
    employees: {
      type: 'array',
      title: 'EMPLOYEES',
      group: 'People',
      items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string', title: 'FULL NAME' } } },
    },
    demand: {
      type: 'array',
      title: 'Demand',
      group: 'Demand',
      view: { type: 'heatmap', rows: 'day', columns: 'hour', value: 'need' },
      items: {
        type: 'object',
        properties: {
          day: { type: 'string', title: 'Day' },
          hour: { type: 'integer', title: 'Hour' },
          need: { type: 'integer', title: 'People needed' },
        },
      },
    },
    shifts: {
      type: 'array',
      title: 'Shifts',
      group: 'Calendar',
      view: 'cards',
      items: { type: 'object', properties: { id: { type: 'integer' }, start: { type: 'string' } } },
    },
  },
  required: [],
}

const DAYS = ['Mon', 'Tue', 'Wed']
const HOURS = [8, 10, 12, 14]
const demandRows = () =>
  DAYS.flatMap((day, d) => HOURS.map((hour, h) => ({ day, hour, need: d * HOURS.length + h + 1 })))

const rostering = (more: Record<string, unknown> = {}) => ({
  parameters: { horizon: 4, min_rest: 11.5, site: 'North' },
  penalties: manyValues('penalty'),
  limits: manyValues('limit'),
  employees: [
    { id: 1, name: 'Ana' },
    { id: 2, name: 'Luis' },
  ],
  demand: demandRows(),
  shifts: [{ id: 1, start: '08:00' }],
  ...more,
})

const plainSchema = {
  type: 'object',
  properties: {
    lines: { type: 'array', title: 'Lines', items: { type: 'object', properties: { id: {}, cap: {} } } },
    orders: { type: 'array', title: 'Orders', items: { type: 'object', properties: { product: {}, qty: {} } } },
  },
  required: [],
}

function resetStore(instanceSchema: Record<string, any> = rosteringSchema, parameters: Record<string, any> = {}) {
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
  // How many edits wait, as the launch panel tells them
  LaunchPanel: {
    name: 'LaunchPanel',
    props: ['draft', 'collapsed', 'collapsible'],
    template: `<aside data-testid="launch-panel">
      <span data-testid="unapplied">{{ draft.pendingChangesCount }}</span>
    </aside>`,
  },
}

let wrapper: VueWrapper<any>

const find = (id: string) => wrapper.find(`[data-testid="${id}"]`)
const findAll = (id: string) => wrapper.findAll(`[data-testid="${id}"]`)
const until = (check: () => void) => vi.waitFor(check, { timeout: 3000, interval: 10 })
const view = () => find('review-view').attributes('data-view')
const grid = () => find('data-grid')
const gridShown = () => grid().exists() && grid().isVisible()
/** A table of one record seen as a table: one line per key, with its value. */
const recordTable = () => wrapper.find('[data-testid^="parameter-"]')
const cell = (rowId: number | string, column: string) =>
  wrapper.find(`tr[data-row-id="${rowId}"] td[data-column="${column}"]`)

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
}

/** Opens the screen and drops a file with `data`; the review comes by itself. */
async function review(data: Record<string, unknown> = rostering()) {
  await openScreen()
  await find('data-step').trigger('drop', {
    dataTransfer: { files: [new File([JSON.stringify(data)], 'roster.json')] },
  })
  await until(() => expect(find('review-tables-list').exists()).toBe(true))
}

async function open(table: string) {
  await find(`review-table-${table}`).trigger('click')
  await flushPromises()
}

/** Types a value in a setting and leaves the field. */
async function setSetting(id: string, value: string) {
  const input = find(`setting-${id}-value`).element.matches('input')
    ? find(`setting-${id}-value`)
    : find(`setting-${id}-value`).find('input')
  await input.setValue(value)
  await input.trigger('change')
  await flushPromises()
}

const settingInput = (id: string) => {
  const field = find(`setting-${id}-value`)
  return (field.element.matches('input') ? field.element : field.find('input').element) as HTMLInputElement
}

describe('new execution, the review', () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    drafts.clear()
    resetStore()
    route.query = {}
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper?.unmount()
    warn.mockRestore()
    document.body.innerHTML = ''
  })

  describe('the overview', () => {
    test('opens first and says how many tables and rows were read', async () => {
      await review()

      expect(view()).toBe('overview')
      expect(find('review-overview-tables').text()).toBe('6tables')
      expect(find('review-overview-rows').text()).toContain('rows')
      expect(find('review-overview').attributes('data-rows')).toBe(find('review-step-meta').text().match(/(\d+) rows/)![1])
    })

    test('lists the groups with their tables and how much each holds', async () => {
      await review()

      const groups = findAll('review-overview-group').map((group) => group.text())
      expect(groups).toHaveLength(4)
      expect(groups[0]).toContain('Settings')
      expect(groups[0]).toContain('Parameters')
      expect(groups[0]).toContain('3 settings')
      expect(groups[1]).toContain('People')
      expect(groups[1]).toContain('Employees')
      expect(groups[1]).toContain('2 rows')
      expect(groups[2]).toContain('Demand')
      expect(groups[2]).toContain('12 rows')
      expect(groups[3]).toContain('Calendar')
      expect(groups[3]).toContain('1 row')
    })

    test('a table opens from it', async () => {
      await review()

      await find('review-overview-table-employees').trigger('click')
      await flushPromises()

      expect(find('review-shown-table').text()).toContain('Employees')
      expect(gridShown()).toBe(true)
    })
  })

  describe('the list of tables', () => {
    test('shows the groups of the schema, each with its tables', async () => {
      await review()

      const groups = findAll('review-tables-group')
      expect(groups.map((group) => group.find('h3, h4, [role="heading"]').text())).toEqual([
        'Settings',
        'People',
        'Demand',
        'Calendar',
      ])
      expect(groups[0].text()).toContain('Parameters')
      expect(groups[0].text()).toContain('Penalties')
      expect(groups[0].text()).toContain('Limits')
      expect(groups[1].text()).toContain('Employees')
    })

    test('a schema without groups gives one list with no headings', async () => {
      resetStore(plainSchema)
      await review({ lines: [{ id: 'L1', cap: 1 }], orders: [{ product: 'P1', qty: 2 }] })

      const groups = findAll('review-tables-group')
      expect(groups).toHaveLength(1)
      expect(groups[0].find('h3, h4, [role="heading"]').exists()).toBe(false)
      expect(groups[0].text()).toContain('Lines')
      expect(groups[0].text()).toContain('Orders')
      expect(find('review-tables-list').text()).not.toContain('Other tables')
    })

    test('the search narrows it, and says when nothing matches', async () => {
      await review()
      const search = find('review-tables-search').element.matches('input')
        ? find('review-tables-search')
        : find('review-tables-search').find('input')

      await search.setValue('dem')
      await flushPromises()
      expect(find('review-table-demand').exists()).toBe(true)
      expect(find('review-table-employees').exists()).toBe(false)
      expect(findAll('review-tables-group')).toHaveLength(1)

      await search.setValue('zzz')
      await flushPromises()
      expect(find('review-tables-none').text()).toBe('No table matches "zzz".')
      expect(findAll('review-tables-group')).toHaveLength(0)
    })

    test('names come from the titles of the schema, never in capitals', async () => {
      await review()

      const list = find('review-tables-list').text()
      expect(list).toContain('Parameters')
      expect(list).toContain('Employees')
      expect(list).not.toContain('PARAMETERS')
      expect(list).not.toContain('EMPLOYEES')

      await open('employees')
      expect(find('review-shown-table').text()).toContain('Employees')
      const headers = grid().findAll('th').map((th) => th.text())
      expect(headers.some((text) => text.includes('Full name'))).toBe(true)
      expect(headers.join(' ')).not.toContain('FULL NAME')
    })
  })

  describe('a table of one record', () => {
    test('is a settings list: name, what it does and value with its unit', async () => {
      await review()
      await open('parameters')

      expect(view()).toBe('settings')
      expect(find('settings-list').attributes('data-layout')).toBe('list')
      expect(find('review-shown-table').text()).toContain('How the plan is built.')
      const horizon = find('setting-horizon')
      expect(horizon.text()).toContain('Planning horizon')
      expect(horizon.text()).toContain('Weeks to plan.')
      expect(horizon.text()).toContain('weeks')
      expect(settingInput('horizon').value).toBe('4')
      // Without a title, the key in words
      expect(find('setting-min_rest').text()).toContain('Min rest')
      expect(gridShown()).toBe(false)
    })

    test('with more than 8 keys it is a compact table', async () => {
      await review()
      await open('penalties')

      expect(view()).toBe('compact')
      expect(find('settings-list').attributes('data-layout')).toBe('table')
      expect(find('settings-list').text()).toContain('Setting')
      expect(find('settings-list').text()).toContain('What it does')
      expect(wrapper.findAll('[data-testid^="setting-penalty"][data-testid$="-value"]')).toHaveLength(10)
    })

    test('declared as a form it is a settings list, also with many keys', async () => {
      await review()
      await open('limits')

      expect(view()).toBe('settings')
      expect(find('settings-list').attributes('data-layout')).toBe('list')
    })

    test('a changed setting says so and can go back to the uploaded value', async () => {
      await review()
      await open('parameters')
      expect(find('setting-horizon-changed').exists()).toBe(false)

      await setSetting('horizon', '6')

      const changed = find('setting-horizon-changed')
      expect(changed.text()).toContain('Changed')
      expect(changed.text()).toContain('uploaded value: 4')
      expect(changed.find('.mdi-pencil').exists()).toBe(true)
      expect(find('setting-min_rest-changed').exists()).toBe(false)

      await find('setting-horizon-revert').trigger('click')
      await flushPromises()

      expect(find('setting-horizon-changed').exists()).toBe(false)
      expect(settingInput('horizon').value).toBe('4')
      expect(find('unapplied').text()).toBe('0')
    })

    test('a wrong number is not taken, and the field says why', async () => {
      await review()
      await open('parameters')

      await setSetting('horizon', 'many')

      expect(find('setting-horizon').text()).not.toContain('Changed')
      expect(find('setting-horizon').find('.settings-list__error').exists()).toBe(true)
      expect(find('unapplied').text()).toBe('0')
    })
  })

  describe('seeing a view as a table and back', () => {
    test('the settings list becomes the table, and the table the settings list', async () => {
      await review()
      await open('parameters')
      expect(find('review-view-switch').text()).toBe('See it as a table')

      await find('review-view-switch').trigger('click')
      await flushPromises()

      expect(find('settings-list').exists()).toBe(false)
      expect(find('parameter-horizon').isVisible()).toBe(true)
      expect(find('parameter-horizon').text()).toContain('Planning horizon')
      expect(find('review-view-switch').text()).toBe('See it as a settings list')

      await find('review-view-switch').trigger('click')
      await flushPromises()

      expect(find('settings-list').exists()).toBe(true)
      expect(recordTable().exists()).toBe(false)
    })

    test('a plain table has no other view to switch to', async () => {
      await review()
      await open('employees')

      expect(gridShown()).toBe(true)
      expect(find('review-view-switch').exists()).toBe(false)
    })
  })

  describe('editing', () => {
    test('a value changed in the settings list waits to be applied, and applying it keeps it', async () => {
      await review()
      await open('parameters')

      await setSetting('horizon', '6')

      expect(find('unapplied').text()).toBe('1')
      expect(find('review-pending').text()).toContain('1')

      await find('review-pending-review').trigger('click')
      await until(() => expect(find('pending-save').exists()).toBe(true))
      await find('pending-save').trigger('click')

      await until(() => expect(find('unapplied').text()).toBe('0'))
      await open('parameters')
      expect(settingInput('horizon').value).toBe('6')
      expect(find('setting-horizon-changed').text()).toContain('uploaded value: 4')
    })

    test('a value changed in the table is the same pending change the settings list shows', async () => {
      await review()
      await open('employees')

      await cell(1, 'name').trigger('pointerdown')
      await grid().trigger('keydown', { key: 'Enter' })
      await flushPromises()
      const input = cell(1, 'name').find('input')
      await input.setValue('Ana María')
      await input.trigger('keydown', { key: 'Enter' })
      await flushPromises()

      expect(find('unapplied').text()).toBe('1')
      expect(cell(1, 'name').text()).toContain('Ana María')
      expect(find('review-table-employees').text()).toContain('1')
    })

    test('a setting can be changed in its table too, and the settings list shows it as changed', async () => {
      await review()
      await open('parameters')
      await setSetting('site', 'South')
      await find('review-view-switch').trigger('click')
      await flushPromises()

      const inTable = find('parameter-site-value')
      const input = inTable.element.matches('input') ? inTable : inTable.find('input')
      expect((input.element as HTMLInputElement).value).toBe('South')
      await input.setValue('East')
      await input.trigger('change')
      await flushPromises()

      await find('review-view-switch').trigger('click')
      await flushPromises()
      expect(settingInput('site').value).toBe('East')
      expect(find('setting-site-changed').text()).toContain('uploaded value: North')
    })
  })

  describe('adding files after editing', () => {
    const { shifts, ...withoutShifts } = rostering()
    const file = (name: string, data: unknown) => new File([JSON.stringify(data)], name)
    const shiftsFile = () => file('shifts.json', { shifts })
    const add = (...files: File[]) =>
      find('create-execution-view').trigger('drop', { dataTransfer: { files } })
    const sizeIs = (tables: number) =>
      until(() => expect(find('review-step-meta').text()).toContain(`${tables} tables`))

    async function applyEdits() {
      await find('review-pending-review').trigger('click')
      await until(() => expect(find('pending-save').exists()).toBe(true))
      await find('pending-save').trigger('click')
      await until(() => expect(find('unapplied').text()).toBe('0'))
    }

    async function editedSetting() {
      await open('parameters')
      return settingInput('horizon').value
    }

    test.each([
      ['waiting to be applied', false],
      ['already applied', true],
    ])('a file with another table keeps an edit that is %s', async (_state, applied) => {
      await review(withoutShifts)
      await open('parameters')
      await setSetting('horizon', '6')
      if (applied) await applyEdits()

      await add(shiftsFile())
      await sizeIs(6)

      expect(await editedSetting()).toBe('6')
      expect(find('setting-horizon-changed').text()).toContain('uploaded value: 4')
      expect(snackbar).not.toHaveBeenCalled()
    })

    test('an edited table whose file changed takes the new file, and the planner is told', async () => {
      await review()
      await open('parameters')
      await setSetting('horizon', '6')
      await open('penalties')
      await setSetting('penalty1', '99')

      await add(file('roster.json', rostering({ parameters: { horizon: 8, min_rest: 11.5, site: 'North' } })))
      await until(() => expect(snackbar).toHaveBeenCalledTimes(1))

      expect(snackbar.mock.calls[0][0]).toContain('Parameters')
      expect(snackbar.mock.calls[0][0]).not.toContain('Penalties')
      expect(await editedSetting()).toBe('8')
      await open('penalties')
      expect(settingInput('penalty1').value).toBe('99')

      // Said once: another file says nothing about them
      await add(file('notes.json', { notes: 'nothing the tables know' }))
      await until(() => expect(find('data-step-list').text()).toContain('notes.json'))
      await find('create-execution-next').trigger('click')
      await flushPromises()
      expect(snackbar).toHaveBeenCalledTimes(1)
    })

    test('an edit made before leaving is kept too when the draft is resumed and a file is added', async () => {
      await review(withoutShifts)
      await open('parameters')
      await setSetting('horizon', '6')
      await until(() => expect([...drafts.values()][0]?.pendingChangesCount).toBe(1))
      wrapper.unmount()
      await openScreen()
      await find('draft-banner-resume').trigger('click')
      await until(() => expect(find('review-tables-list').exists()).toBe(true))

      await add(shiftsFile())
      await sizeIs(6)

      expect(await editedSetting()).toBe('6')
      expect(find('setting-horizon-changed').text()).toContain('uploaded value: 4')
    })

    test('an edit is still there after a file that needed a decision is taken out', async () => {
      await review()
      await open('parameters')
      await setSetting('horizon', '6')

      await add(new File(['{ broken'], 'broken.json'))
      await until(() => expect(find('data-step-list').text()).toContain('broken.json'))
      await find('data-step-list')
        .findAll('button')
        .find((button) => button.text() === 'Remove')!
        .trigger('click')
      await sizeIs(6)

      expect(await editedSetting()).toBe('6')
    })

    test('a setting put back to what was uploaded stays so', async () => {
      await review(withoutShifts)
      await open('parameters')
      await setSetting('horizon', '6')
      await add(shiftsFile())
      await sizeIs(6)
      await open('parameters')
      await find('setting-horizon-revert').trigger('click')
      await flushPromises()

      await add(file('more.json', { shifts: [{ id: 2, start: '10:00' }] }))
      await until(() => expect(find('data-step-conflict').exists()).toBe(true))
      await find('create-execution-next').trigger('click')
      await until(() => expect(find('review-tables-list').isVisible()).toBe(true))

      expect(await editedSetting()).toBe('4')
    })

    test('"Start over" forgets the edits: the same file comes back as it is', async () => {
      await review()
      await open('parameters')
      await setSetting('horizon', '6')
      await find('create-execution-change-files').trigger('click')
      await find('create-execution-start-over').trigger('click')
      const confirm = () =>
        document.body.querySelector<HTMLElement>('[data-testid="create-execution-start-over-confirm"]')
      await until(() => expect(confirm()).not.toBeNull())
      confirm()!.click()
      await until(() => expect(find('data-step-dropzone').exists()).toBe(true))

      await find('data-step').trigger('drop', { dataTransfer: { files: [file('roster.json', rostering())] } })
      await sizeIs(6)

      expect(await editedSetting()).toBe('4')
    })
  })

  describe('a big table', () => {
    test('with tens of thousands of rows only a window of them is on the page', async () => {
      const shifts = Array.from({ length: 30_000 }, (_, i) => ({ id: i + 1, start: `${String(i % 24).padStart(2, '0')}:00` }))
      await review(rostering({ shifts }))

      expect(find('review-overview').text()).toContain('30,000 rows')
      await open('shifts')

      expect(gridShown()).toBe(true)
      const rows = grid().findAll('tr[data-row-id]')
      expect(rows.length).toBeGreaterThan(0)
      expect(rows.length).toBeLessThan(100)
      expect(cell(1, 'start').text()).toBe('00:00')
    })
  })

  describe('what the app sets', () => {
    test('group and view of a table win over the schema', async () => {
      resetStore(rosteringSchema, {
        createExecution: {
          tables: {
            employees: { group: 'Staff' },
            demand: { group: 'Staff', view: 'table' },
            penalties: { view: 'table' },
          },
        },
      })
      await review()

      const groups = findAll('review-tables-group')
      const staff = groups.find((group) => group.text().includes('Staff'))!
      expect(staff.text()).toContain('Employees')
      expect(staff.text()).toContain('Demand')
      expect(find('review-tables-list').text()).not.toContain('People')

      await open('demand')
      expect(find('table-heatmap').exists()).toBe(false)
      expect(gridShown()).toBe(true)
      expect(find('review-view-switch').exists()).toBe(false)

      await open('penalties')
      expect(find('settings-list').exists()).toBe(false)
      expect(find('parameter-penalty1').isVisible()).toBe(true)
    })

    test('a table of rows can be made a heatmap by the app', async () => {
      resetStore(plainSchema, {
        createExecution: {
          tables: { orders: { group: 'Sales', view: { type: 'heatmap', rows: 'product', columns: 'week', value: 'qty' } } },
        },
      })
      await review({
        lines: [{ id: 'L1', cap: 1 }],
        orders: [
          { product: 'P1', week: 1, qty: 5 },
          { product: 'P1', week: 2, qty: 7 },
        ],
      })

      await open('orders')

      expect(view()).toBe('heatmap')
      expect(findAll('review-tables-group').some((group) => group.text().includes('Sales'))).toBe(true)
    })
  })

  describe('a view that is not understood', () => {
    test('shows the table, with nothing wrong on screen', async () => {
      await review()
      await open('shifts')

      expect(gridShown()).toBe(true)
      expect(cell(1, 'start').text()).toBe('08:00')
      expect(find('review-view-switch').exists()).toBe(false)
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
      expect(snackbar).not.toHaveBeenCalled()
    })
  })

  describe('a heatmap', () => {
    const cells = () => find('table-heatmap').findAll('[role="gridcell"]')
    const heatCell = (row: number, column: number) => find('table-heatmap').find(`[data-cell="${row}:${column}"]`)
    const luminance = (cellWrapper: DOMWrapper<Element>) => {
      const [r, g, b] = (cellWrapper.element as HTMLElement).style.backgroundColor.match(/\d+/g)!.map(Number)
      return r + g + b
    }

    test('is a grid with a cell per row and column value, the number in it and a tint by value', async () => {
      await review()
      await open('demand')

      expect(view()).toBe('heatmap')
      expect(find('table-heatmap').find('[role="grid"]').attributes('aria-label')).toBe('Demand')
      expect(cells()).toHaveLength(DAYS.length * HOURS.length)
      expect(find('table-heatmap').findAll('[role="columnheader"]').slice(1).map((th) => th.text())).toEqual(['8', '10', '12', '14'])
      expect(find('table-heatmap').findAll('[role="rowheader"]').map((th) => th.text())).toEqual(DAYS)
      expect(heatCell(0, 0).text()).toBe('1')
      expect(heatCell(2, 3).text()).toBe('12')
      // The more people needed, the darker the cell
      expect(luminance(heatCell(2, 3))).toBeLessThan(luminance(heatCell(1, 1)))
      expect(luminance(heatCell(1, 1))).toBeLessThan(luminance(heatCell(0, 0)))
      expect(gridShown()).toBe(false)
    })

    test('each cell reads with its row, its column and its value', async () => {
      await review()
      await open('demand')

      expect(heatCell(0, 0).attributes('aria-label')).toBe('Day Mon, Hour 8: People needed 1')
      expect(heatCell(2, 3).attributes('aria-label')).toBe('Day Wed, Hour 14: People needed 12')
    })

    test('the arrow keys move between the cells, one of them in the tab order', async () => {
      await review()
      await open('demand')
      const inTabOrder = () => cells().filter((c) => c.attributes('tabindex') === '0')
      expect(inTabOrder()).toHaveLength(1)
      expect(inTabOrder()[0].attributes('data-cell')).toBe('0:0')

      ;(heatCell(0, 0).element as HTMLElement).focus()
      await heatCell(0, 0).trigger('keydown', { key: 'ArrowRight' })
      expect(document.activeElement).toBe(heatCell(0, 1).element)
      await heatCell(0, 1).trigger('keydown', { key: 'ArrowDown' })
      expect(document.activeElement).toBe(heatCell(1, 1).element)
      await heatCell(1, 1).trigger('keydown', { key: 'ArrowLeft' })
      await heatCell(1, 0).trigger('keydown', { key: 'ArrowUp' })
      expect(document.activeElement).toBe(heatCell(0, 0).element)
      // The edge stops it
      await heatCell(0, 0).trigger('keydown', { key: 'ArrowUp' })
      expect(document.activeElement).toBe(heatCell(0, 0).element)

      await heatCell(0, 0).trigger('keydown', { key: 'End' })
      expect(document.activeElement).toBe(heatCell(0, 3).element)
      expect(inTabOrder()).toHaveLength(1)
      expect(inTabOrder()[0].attributes('data-cell')).toBe('0:3')
    })

    test('cannot be edited; seen as a table, its values can, and the heatmap follows', async () => {
      await review()
      await open('demand')
      expect(find('table-heatmap').find('input').exists()).toBe(false)
      expect(find('review-view').text()).toContain('To change a value, see it as a table.')

      await find('review-view-switch').trigger('click')
      await flushPromises()
      expect(find('table-heatmap').exists()).toBe(false)
      expect(gridShown()).toBe(true)
      expect(find('review-view-switch').text()).toBe('See it as a heatmap')

      const first = grid().find('tr[data-row-id] td[data-column="need"]')
      await first.trigger('pointerdown')
      await grid().trigger('keydown', { key: 'Enter' })
      await flushPromises()
      const input = grid().find('td[data-column="need"] input')
      await input.setValue('40')
      await input.trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(find('unapplied').text()).toBe('1')

      await find('review-view-switch').trigger('click')
      await flushPromises()
      expect(heatCell(0, 0).text()).toBe('40')
    })

    test('with more cells than the cap, the table is shown', async () => {
      const demand = Array.from({ length: 60 * 40 }, (_, i) => ({ day: `D${i % 60}`, hour: Math.floor(i / 60), need: i }))
      await review(rostering({ demand }))

      await open('demand')

      expect(find('table-heatmap').exists()).toBe(false)
      expect(gridShown()).toBe(true)
      expect(find('review-view-switch').exists()).toBe(false)
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    test('with a declared field the table does not have, the table is shown', async () => {
      resetStore(rosteringSchema, {
        createExecution: {
          tables: { demand: { view: { type: 'heatmap', rows: 'day', columns: 'hour', value: 'people' } } },
        },
      })
      await review()

      await open('demand')

      expect(find('table-heatmap').exists()).toBe(false)
      expect(gridShown()).toBe(true)
      expect(find('review-view-switch').exists()).toBe(false)
    })
  })

  describe('in a narrow place', () => {
    test('the list of tables folds into a button above the data', async () => {
      let resize: (width: number) => void = () => {}
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: (entries: any[]) => void) {
            const previous = resize
            resize = (width) => {
              previous(width)
              callback([{ contentRect: { width, height: 600 } }])
            }
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      )
      await review()
      expect(find('review-tables-toggle').exists()).toBe(false)

      resize(600)
      await flushPromises()

      const toggle = find('review-tables-toggle')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      expect(find('review-table-employees').exists() && find('review-table-employees').isVisible()).toBe(false)

      await toggle.trigger('click')
      expect(find('review-tables-toggle').attributes('aria-expanded')).toBe('true')
      expect(find('review-table-employees').isVisible()).toBe(true)
      vi.unstubAllGlobals()
    })
  })
})
