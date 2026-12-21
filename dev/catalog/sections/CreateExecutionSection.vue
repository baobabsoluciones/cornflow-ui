<template>
  <div class="catalog-section">
    <h1 class="catalog-section__title">Create execution</h1>
    <p class="catalog-section__lead">
      The blocks of the create-execution flows (<code>src/components/create-execution/</code>), fed
      here by sample drafts. A flow of an app's own composes them around
      <code>useExecutionDraft</code> (<code>docs/create-execution-flows.md</code>).
    </p>

    <CatalogBlock
      name="ExecutionSteps"
      api="steps · current → go"
      note="A bar of steps for a flow that goes by steps: buttons, the current one marked, the done ones with a check. It wraps on a narrow window."
    >
      <ExecutionSteps :steps="stepItems" :current="currentStep" @go="currentStep = $event" />
    </CatalogBlock>

    <CatalogBlock
      name="DataStep · ReviewStep"
      api="draft → browse, files · draft"
      note="The data step: before any file, when all of it is the drop zone, and what it understood from the files with what needs the user. ReviewStep shows the tables of a loaded draft."
      column
    >
      <div class="grid grid--wide">
        <div v-for="sample in stepSamples" :key="sample.label" class="sample">
          <span class="caption">{{ sample.label }}</span>
          <div class="step-frame">
            <DataStep :draft="sample.draft" />
          </div>
        </div>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="ReviewTableList · ReviewOverview"
      api="v-model · groups · collapsed · tables · rows · groups → open"
      note="The tables of the review in their groups, with a search, and the overview it opens on. The names are the schema's titles in sentence case."
    >
      <div class="review-frame">
        <ReviewTableList v-model="reviewTable" :groups="reviewGroups" />
        <ReviewOverview :tables="4" :rows="149" :groups="reviewGroups" @open="reviewTable = $event" />
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="SettingsList"
      api="rows · dense · readOnly · ariaLabel → update:value, revert"
      note="A table of one record as settings: name, what it does and value with its unit. A changed one says so and can go back to the uploaded value. Dense, for a table with many keys."
      column
    >
      <div class="grid grid--wide">
        <div class="sample">
          <span class="caption">list</span>
          <SettingsList :rows="settingRows" @update:value="setSetting" @revert="revertSetting" />
        </div>
        <div class="sample">
          <span class="caption">dense</span>
          <SettingsList :rows="settingRows" dense @update:value="setSetting" @revert="revertSetting" />
        </div>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="TableHeatmap"
      api="model · rowTitle · columnTitle · valueTitle · ariaLabel · formatRow · formatColumn · formatValue"
      note="A table with two keys and a number as a grid tinted by the value, read only. The arrow keys move between the cells; the text is dark or light as the tint needs."
    >
      <TableHeatmap
        v-if="heatmapModel"
        :model="heatmapModel"
        aria-label="Demand"
        row-title="Day"
        column-title="Hour"
        value-title="People needed"
      />
    </CatalogBlock>

    <CatalogBlock
      name="ExecutionDataCard"
      api="draft · highlight"
      note="Empty, as each data source mode offers it, and after a load that failed."
      column
    >
      <div class="grid">
        <div v-for="sample in dataSamples" :key="sample.label" class="sample">
          <span class="caption">{{ sample.label }}</span>
          <div class="data-frame">
            <ExecutionDataCard :draft="sample.draft" />
          </div>
        </div>
      </div>
    </CatalogBlock>

    <CatalogBlock name="LoadFiltersForm" api="fields · values · showErrors → change">
      <div class="filters-frame">
        <LoadFiltersForm
          :fields="filterFields"
          :values="filterValues"
          show-errors
          @change="(key, value) => (filterValues = { ...filterValues, [key]: value })"
        />
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="ChecksStatus"
      api="status · results · checkedAt · failure · blocking · disabled · highlight · linkToFindings → run, findings"
      column
    >
      <div class="grid">
        <div v-for="sample in checkSamples" :key="sample.status" class="sample">
          <span class="caption">{{ sample.status }}</span>
          <div class="panel-frame">
            <ChecksStatus
              :status="sample.status"
              :results="sample.results"
              :checked-at="checkedAt"
              :blocking="true"
            />
          </div>
        </div>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="ReviewFindings"
      api="findings · status · failure → show, run · slot actions"
      note="What the checks found, at the top of the review: a finding with a target shows its rows in their table, one without shows them in place, and a check of one value shows the value."
      column
    >
      <ReviewFindings :findings="findings" status="errors" />
    </CatalogBlock>

    <CatalogBlock
      name="ChecksDetailDialog"
      api="v-model · results · initialKey"
      note="Everything the checks found: the checks on the left, the rows of the picked one on the right, with a search."
    >
      <CoreButton
        variant="outlined"
        icon="mdi-shield-search"
        text="Open the checks detail"
        @click="checksDetailOpen = true"
      />
      <ChecksDetailDialog v-model="checksDetailOpen" :results="[error, warning]" />
    </CatalogBlock>

    <CatalogBlock
      name="ExecutionParametersForm · ParameterInput"
      api="fields · values · solvers · defaultSolver · fromData · highlight · showErrors → change"
    >
      <div class="panel-frame">
        <ExecutionParametersForm
          :fields="parameterFields"
          :values="parameterValues"
          :solvers="['mip.highs', 'mip.gurobi', 'heuristic.greedy']"
          default-solver="mip.highs"
          :from-data="['start_date']"
          @change="(key, value) => (parameterValues = { ...parameterValues, [key]: value })"
        />
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="LaunchPanel"
      api="draft · v-model:collapsed → go, view, history"
      note="Cannot launch and why; ready with unapplied changes and developer mode; with an uploaded solution; launched; folded."
    >
      <div class="panel-row">
        <div v-for="sample in panelSamples" :key="sample.label" class="sample">
          <span class="caption">{{ sample.label }}</span>
          <div class="launch-frame" :class="{ 'is-collapsed': sample.collapsed }">
            <LaunchPanel :draft="sample.draft" :collapsed="sample.collapsed" />
          </div>
        </div>
      </div>
    </CatalogBlock>

    <CatalogBlock name="LaunchResult" api="name · execution → view, another, history">
      <div v-for="state in [-7, 0, 1, -1]" :key="state" class="panel-frame">
        <LaunchResult
          name="Plan week 43"
          :execution="{ executionId: 'e1', state, createdAt: minutesAgo(2), config: { timeLimit: 300 } }"
        />
      </div>
    </CatalogBlock>

    <CatalogBlock name="DraftBanner · ExitCreateExecutionDialog" api="draft → resume, discard · modelValue · saving → save, leave, cancel" column>
      <DraftBanner :draft="savedDraft" />
      <div><CoreButton variant="outlined" text="Open the exit dialog" @click="exitOpen = true" /></div>
      <ExitCreateExecutionDialog
        v-model="exitOpen"
        @save="exitOpen = false"
        @leave="exitOpen = false"
        @cancel="exitOpen = false"
      />
    </CatalogBlock>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import ChecksDetailDialog from '@cornflow-ui/core/components/create-execution/ChecksDetailDialog.vue'
import ChecksStatus from '@cornflow-ui/core/components/create-execution/ChecksStatus.vue'
import DataStep from '@cornflow-ui/core/components/create-execution/DataStep.vue'
import DraftBanner from '@cornflow-ui/core/components/create-execution/DraftBanner.vue'
import ExecutionDataCard from '@cornflow-ui/core/components/create-execution/ExecutionDataCard.vue'
import ExecutionSteps from '@cornflow-ui/core/components/create-execution/ExecutionSteps.vue'
import ExecutionParametersForm from '@cornflow-ui/core/components/create-execution/ExecutionParametersForm.vue'
import ExitCreateExecutionDialog from '@cornflow-ui/core/components/create-execution/ExitCreateExecutionDialog.vue'
import LaunchPanel from '@cornflow-ui/core/components/create-execution/LaunchPanel.vue'
import ReviewFindings from '@cornflow-ui/core/components/create-execution/ReviewFindings.vue'
import LaunchResult from '@cornflow-ui/core/components/create-execution/LaunchResult.vue'
import LoadFiltersForm from '@cornflow-ui/core/components/create-execution/LoadFiltersForm.vue'
import ReviewOverview from '@cornflow-ui/core/components/create-execution/ReviewOverview.vue'
import ReviewTableList from '@cornflow-ui/core/components/create-execution/ReviewTableList.vue'
import SettingsList, {
  type SettingRow,
} from '@cornflow-ui/core/components/create-execution/SettingsList.vue'
import TableHeatmap from '@cornflow-ui/core/components/create-execution/TableHeatmap.vue'
import type { CheckResult } from '@cornflow-ui/core/composables/create-execution/checkResults'
import {
  groupReviewTables,
  type ReviewTable,
} from '@cornflow-ui/core/composables/create-execution/reviewTables'
import type { ChecksStatus as Status } from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'
import { buildHeatmap } from '@cornflow-ui/core/utils/tablePresentation'
import CatalogBlock from '../CatalogBlock.vue'

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const checkedAt = new Date()

const noop = () => {}
const asyncNoop = async () => true

/** A sample of what `useExecutionDraft` returns, with only what the blocks read. */
function sampleDraft(overrides: Record<string, any> = {}) {
  return reactive({
    execution: { instance: null, config: {}, name: '', description: '' },
    files: [] as File[],
    loadStatus: 'empty',
    loadErrors: null,
    rawLoadErrors: null,
    loadWarning: null,
    fromExecution: null,
    nameProposed: false,
    fromDataKeys: [],
    dataErrors: null,
    checks: { status: 'none', results: [], checkedAt: null, failure: null, instanceId: null },
    settingsFromLastLaunch: false,
    launch: { running: false, step: null, executionId: null },
    solution: { enabled: false, file: null, data: null, errors: null },
    etlReviewState: null,
    acceptedExtensions: ['xlsx', 'csv', 'json'],
    dataSourceMode: 'files',
    loadFilterFields: [],
    parameterFields: [],
    showParameters: true,
    showSolver: false,
    solvers: [],
    defaultSolver: '',
    developerMode: false,
    blockOnCheckErrors: true,
    hasChecks: true,
    isLoaded: false,
    canLoad: false,
    filtersChanged: false,
    filesChanged: false,
    missingRequiredFilters: [],
    pendingChangesCount: 0,
    missing: [],
    canLaunch: false,
    isLaunched: false,
    launchedExecution: null,
    step: 'data',
    reading: null,
    dataSize: { tables: 0, rows: 0 },
    readingBlockerCount: 0,
    filters: {},
    readFiles: asyncNoop,
    removeFileAndRead: asyncNoop,
    matchSource: asyncNoop,
    undoSourceChoice: asyncNoop,
    chooseTableSource: asyncNoop,
    goToStep: noop,
    addFiles: noop,
    removeFile: noop,
    setFilter: noop,
    load: asyncNoop,
    setInstance: noop,
    setDataErrors: noop,
    registerPendingChangesApplier: noop,
    registerPendingChangesPreview: noop,
    resetSettingsToDefaults: noop,
    setParameter: noop,
    setName: noop,
    setDescription: noop,
    runChecks: asyncNoop,
    setSolutionMode: noop,
    setSolutionFile: asyncNoop,
    launchExecution: asyncNoop,
    reset: noop,
    ...overrides,
  }) as any
}

const filterFields = [
  {
    key: 'plant',
    title: 'Plant to load',
    type: 'select',
    required: true,
    options: [
      { value: 'north', label: 'North plant' },
      { value: 'south', label: 'South plant' },
    ],
  },
  { key: 'since', title: 'Data since', type: 'date' },
]
const filterValues = ref<Record<string, unknown>>({})

const dataSamples = [
  { label: 'files', draft: sampleDraft() },
  { label: 'database', draft: sampleDraft({ dataSourceMode: 'database', canLoad: true }) },
  {
    label: 'database-filtered',
    draft: sampleDraft({ dataSourceMode: 'database-filtered', loadFilterFields: filterFields, missingRequiredFilters: [filterFields[0]] }),
  },
  {
    label: 'error',
    draft: sampleDraft({
      loadStatus: 'error',
      files: [new File([''], 'data_with_errors.xlsx')],
      loadErrors: {
        count: 3,
        groups: [
          {
            table: 'lines',
            title: 'Lines',
            items: ['Row 1 (L1): Capacity: must be a number', 'Row 2 (L2): Capacity: must be a number', 'and 1 more'],
          },
        ],
      },
    }),
  },
]

const currentStep = ref('review')
const stepItems = [
  { key: 'data', title: 'Data', hint: 'plan_week_43.xlsx', done: true },
  { key: 'review', title: 'Review', hint: 'Optional' },
  { key: 'launch', title: 'Launch', hint: 'Name, settings, solve' },
]

const readSource = (file: string, name: string, kind: string, rows: number, more: Record<string, any>) => ({
  id: `${file}::${name}`,
  file,
  name,
  kind,
  rows,
  columns: [],
  table: null,
  suggestion: null,
  leftOutByUser: false,
  ...more,
})

const stepSamples = [
  { label: 'no files yet', draft: sampleDraft() },
  {
    label: 'what was understood, and what needs the user',
    draft: sampleDraft({
      files: [new File([''], 'plan_week_43.xlsx'), new File([''], 'lines.csv'), new File([''], 'old.json')],
      readingBlockerCount: 3,
      reading: {
        sources: [
          readSource('plan_week_43.xlsx', 'lines', 'sheet', 12, { status: 'matched', table: 'lines' }),
          readSource('lines.csv', 'lines', 'file', 4, { status: 'matched', table: 'lines' }),
          readSource('plan_week_43.xlsx', 'Pedidos', 'sheet', 58, {
            status: 'unmatched',
            suggestion: 'orders',
            columns: ['product', 'quantity', 'week'],
          }),
          readSource('plan_week_43.xlsx', 'Notes', 'sheet', 3, { status: 'left-out' }),
        ],
        missing: [
          { table: 'calendar', required: true },
          { table: 'holidays', required: false },
        ],
        conflicts: [
          {
            table: 'lines',
            kind: 'rows',
            choice: 'join',
            sources: [
              { id: 'plan_week_43.xlsx::lines', rows: 12 },
              { id: 'lines.csv::lines', rows: 4 },
            ],
          },
        ],
        unreadable: [{ file: 'old.json', reason: 'The file is not valid JSON.' }],
      },
    }),
  },
]

const reviewTable = ref<string | null>(null)
const reviewTableOf = (
  key: string,
  label: string,
  rows: number,
  group: string,
  view: ReviewTable['view'],
): ReviewTable => ({
  key,
  label,
  rows,
  pending: key === 'parameters' ? 1 : 0,
  isObject: view === 'settings',
  group,
  description: '',
  view,
  declared: null,
})
const reviewGroups = groupReviewTables([
  reviewTableOf('parameters', 'Parameters', 3, 'Settings', 'settings'),
  reviewTableOf('employees', 'Employees', 42, 'People', 'table'),
  reviewTableOf('contracts', 'Contracts', 13, 'People', 'table'),
  reviewTableOf('demand', 'Demand', 91, 'Demand', 'heatmap'),
])

const uploadedSettings: Record<string, unknown> = { horizon: 4, overtime: false, rest: 12 }
const settingValues = ref<Record<string, unknown>>({ ...uploadedSettings, rest: 11 })
const settingRows = computed<SettingRow[]>(() =>
  [
    { id: 'horizon', label: 'Weeks to plan', description: 'How many weeks the plan covers.', unit: 'weeks', type: 'number' },
    { id: 'overtime', label: 'Allow overtime', description: 'Whether shifts may go over the contract hours.', type: 'boolean' },
    { id: 'rest', label: 'Rest between shifts', description: 'The least time off between two shifts of a person.', unit: 'h', type: 'number' },
  ].map((row) => ({
    id: row.id,
    label: row.label,
    description: row.description,
    unit: row.unit,
    column: { key: row.id, title: row.label, type: row.type } as SettingRow['column'],
    value: settingValues.value[row.id],
    changed: settingValues.value[row.id] !== uploadedSettings[row.id],
    uploaded: uploadedSettings[row.id],
  })),
)
function setSetting(id: string, value: unknown) {
  settingValues.value = { ...settingValues.value, [id]: value }
}
function revertSetting(id: string) {
  setSetting(id, uploadedSettings[id])
}

const heatmapModel = buildHeatmap(
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].flatMap((day, d) =>
    [8, 10, 12, 14, 16, 18].map((hour, h) => ({ day: `${d + 1} ${day}`, hour, people: 2 + ((d * 3 + h * 5) % 9) })),
  ),
  { type: 'heatmap', rows: 'day', columns: 'hour', value: 'people' },
)

const warning: CheckResult = {
  key: 'tight',
  title: 'Tight capacity',
  description: 'Lines used above 95 % of their capacity',
  kind: 'warning',
  isWarning: true,
  target: null,
  columns: [{ key: 'line', title: 'Line' }, { key: 'use', title: 'Use (%)' }, { key: 'week', title: 'Week' }],
  records: [{ line: 'L2', use: 97.5, week: 43 }],
}
const error: CheckResult = {
  key: 'missing',
  title: 'Products not defined',
  description: '',
  kind: 'error',
  isWarning: false,
  target: { table: 'orders', rowKeys: [{ product: 'P-199' }, { product: 'P-207' }, { product: 'P-212' }, { product: 'P-230' }], properties: [] },
  columns: [{ key: 'product', title: 'Product' }, { key: 'week', title: 'Week' }],
  records: [
    { product: 'P-199', week: 43 },
    { product: 'P-207', week: 44 },
    { product: 'P-212', week: 44 },
    { product: 'P-230', week: 45 },
  ],
}
const single: CheckResult = {
  key: 'horizon',
  title: 'Long horizon',
  description: 'More than five weeks take long to solve',
  kind: 'warning',
  isWarning: true,
  target: { table: 'parameters', rowKeys: [], properties: ['horizon'] },
  columns: [{ key: 'value', title: 'Value' }],
  records: [{ value: 8 }],
  value: 8,
}
const findings = [error, warning, single]
const checksDetailOpen = ref(false)

const checkSamples: { status: Status; results: CheckResult[] }[] = [
  { status: 'none', results: [] },
  { status: 'queued', results: [] },
  { status: 'running', results: [] },
  { status: 'ok', results: [] },
  { status: 'warnings', results: [warning] },
  { status: 'errors', results: [error, warning] },
  { status: 'stale', results: [warning] },
  { status: 'failed', results: [] },
  { status: 'timeout', results: [] },
]

const parameterFields = [
  {
    key: 'objective',
    title: 'Objective',
    type: 'select',
    required: true,
    options: [
      { value: 'cost', label: 'Cost' },
      { value: 'service', label: 'Service' },
      { value: 'balanced', label: 'Balanced' },
    ],
  },
  {
    key: 'horizon',
    title: 'Horizon',
    type: 'select',
    options: [
      { value: 1, label: '1 week' },
      { value: 2, label: '2 weeks' },
      { value: 4, label: '4 weeks' },
      { value: 8, label: '8 weeks' },
    ],
  },
  { key: 'start_date', title: 'Plan start date', type: 'date' },
  { key: 'timeLimit', title: 'Time limit', type: 'number', default: 300, suffix: 'sec' },
  { key: 'gap', title: 'Optimality gap', type: 'float', default: 0.01 },
  { key: 'overtime', title: 'Allow overtime', type: 'boolean', default: false },
]
const parameterValues = ref<Record<string, unknown>>({
  start_date: '2026-10-26',
  timeLimit: 300,
  gap: 0.01,
  overtime: false,
  solver: 'mip.highs',
})

const panelSamples = [
  {
    label: 'missing',
    collapsed: false,
    draft: sampleDraft({
      parameterFields,
      execution: { instance: null, config: { timeLimit: 300, gap: 0.01, overtime: false }, name: '', description: '' },
      missing: [
        { key: 'data', text: 'The data is missing', target: 'data' },
        { key: 'name', text: 'The name is missing', target: 'name' },
        { key: 'param:objective', text: '“Objective” is missing', target: 'param:objective' },
      ],
    }),
  },
  {
    label: 'ready · unapplied changes · developer mode',
    collapsed: false,
    draft: sampleDraft({
      isLoaded: true,
      parameterFields,
      developerMode: true,
      nameProposed: true,
      canLaunch: true,
      pendingChangesCount: 2,
      checks: { status: 'warnings', results: [warning], checkedAt },
      execution: { instance: {}, config: { ...parameterValues.value, objective: 'cost' }, name: 'Plan week 43', description: '' },
    }),
  },
  {
    label: 'developer mode · with an uploaded solution',
    collapsed: false,
    draft: sampleDraft({
      isLoaded: true,
      developerMode: true,
      canLaunch: true,
      solution: { enabled: true, file: new File(['{}'], 'solution_week_43.json'), data: { plan: [] }, errors: null },
      checks: { status: 'ok', results: [], checkedAt },
      execution: { instance: {}, config: {}, name: 'Plan week 43', description: '' },
    }),
  },
  {
    label: 'launched',
    collapsed: false,
    draft: sampleDraft({
      isLaunched: true,
      execution: { instance: {}, config: {}, name: 'Plan week 43', description: '' },
      launchedExecution: { executionId: 'e1', state: 0, createdAt: minutesAgo(1), config: { timeLimit: 300 } },
    }),
  },
  {
    label: 'folded',
    collapsed: true,
    draft: sampleDraft({ missing: [{ key: 'data', text: 'The data is missing', target: 'data' }] }),
  },
]

const savedDraft = {
  savedAt: new Date().toISOString(),
  name: 'Plan week 43',
  description: '',
  config: {},
  instanceData: null,
  files: [],
  loadedFileNames: [],
  loadedFilters: null,
  fromExecution: null,
  pendingChanges: null,
  pendingChangesCount: 1,
}
const exitOpen = ref(false)
</script>

<style scoped>
.catalog-section__lead {
  margin: 0;
  color: var(--color-text-muted);
}

.caption {
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  align-items: start;
  gap: calc(var(--spacing) * 4);
}

.grid--wide {
  grid-template-columns: repeat(auto-fill, minmax(520px, 1fr));
}

.step-frame {
  display: flex;
  flex-direction: column;
  min-height: 360px;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-lg);
}

.review-frame {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: calc(var(--spacing) * 4);
  width: 100%;
  padding: calc(var(--spacing) * 3);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-lg);
}

.sample {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
}

.data-frame {
  height: 380px;
}

.filters-frame {
  width: 520px;
}

.panel-frame {
  width: 340px;
  padding: calc(var(--spacing) * 4);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-lg);
}

.panel-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: calc(var(--spacing) * 4);
}

.launch-frame {
  width: 340px;
  height: 640px;
}

.launch-frame.is-collapsed {
  width: 56px;
}
</style>
