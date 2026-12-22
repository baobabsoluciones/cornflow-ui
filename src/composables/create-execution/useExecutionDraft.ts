/**
 * useExecutionDraft — everything a "create execution" flow does, without any UI.
 *
 * It holds the execution being prepared (data, parameters, name), brings the data in (files, or
 * the database through the ETL), runs the data checks (by themselves once the review shows, on one
 * temporary instance that is updated on every run and deleted with the draft), syncs the ETL review,
 * launches the execution (or creates it with an uploaded solution) and says what is still missing
 * to launch. Core's flows are built on it, and so can an app's own flow in its `src/app`
 * (see docs/create-execution-flows.md): the screen is theirs, the calls to the backend stay here.
 *
 * Call it once per flow, inside `setup`. It returns a reactive object: read `draft.isLoaded`,
 * `draft.missing`… directly, in the script and in the template.
 */
import {
  computed,
  getCurrentScope,
  markRaw,
  onScopeDispose,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { ErrorObject } from 'ajv'
import config from '@cornflow-ui/core/config'
import { ExecutionState, FAILED_STATES, isExecutionActive } from '@cornflow-ui/core/utils/executionStates'
import ExecutionRepository from '@cornflow-ui/core/repositories/ExecutionRepository'
import InstanceRepository from '@cornflow-ui/core/repositories/InstanceRepository'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import {
  useInstanceProcessing,
  type ProcessingResult,
} from '@cornflow-ui/core/composables/useInstanceProcessing'
import { useEtlFlowController } from '@cornflow-ui/core/composables/project-execution/useEtlFlowController'
import { useTableChanges } from '@cornflow-ui/core/composables/useTableChanges'
import { createKeptEdits } from '@cornflow-ui/core/composables/create-execution/keptEdits'
import { getPremiumEtlBackend } from '@cornflow-ui/core/plugins/extensions'
import { showSnackbar } from '@cornflow-ui/core/services/SnackbarService'
import { pickLoadFilterValues } from '@cornflow-ui/core/utils/schemaUtils'
import { pickedSummary } from '@cornflow-ui/core/components/core/CoreMultiSelect.vue'
import session from '@cornflow-ui/core/services/AuthService'
import {
  applySourceConfigFieldValues,
  configFieldLabel,
  isEmptyConfigValue,
  resolveAllConfigFieldValues,
  seedConfigFieldDefaults,
} from './configFieldValues'
import { groupLoadErrors, singleLoadError, type LoadErrors } from './loadErrors'
import {
  proposeExecutionName,
  type ProposeExecutionName,
} from './executionName'
import { checkResultsOf, type CheckResult } from './checkResults'
import { useUploadedSolution } from './useUploadedSolution'
import {
  readData,
  readingBlockers,
  readingPassesByItself,
  type DataReading,
  type DataSource,
  type SourceChoices,
  type TableChoice,
  type TableChoices,
  type UnreadableFile,
} from './dataReading'
import {
  publishActiveExecutionDraft,
  withdrawActiveExecutionDraft,
} from './activeDraft'
import {
  launchSettingsKey,
  readLaunchSettings,
  writeLaunchSettings,
} from './launchSettingsStore'
import {
  deleteExecutionDraft,
  draftKey,
  readExecutionDraft,
  writeExecutionDraft,
  type ExecutionDraft,
} from './executionDraftStore'

export type LoadStatus = 'empty' | 'loading' | 'loaded' | 'error'
/**
 * Where the data checks stand: not run, waiting for their turn, running, done (`ok`, `warnings`,
 * `errors`), out of date (`stale`: the data changed since), or not done (`failed`, `timeout`).
 */
export type ChecksStatus =
  | 'none'
  | 'queued'
  | 'running'
  | 'ok'
  | 'warnings'
  | 'errors'
  | 'stale'
  | 'failed'
  | 'timeout'

/** Past this, a run of the checks is given up: the screen says so and offers to run them again. */
export const CHECKS_TIME_LIMIT_MS = 90_000
/** How long after the last change of the data the checks run again by themselves. */
export const CHECKS_RERUN_DELAY_MS = 2_000
/** How often a run of the checks is asked whether it finished. */
export const CHECKS_POLL_MS = 1_500
export type LaunchStep = 'sync' | 'execution' | 'solution'
/** The steps of the guided flow. */
export type FlowStep = 'data' | 'review' | 'launch'

/** How the data card offers to bring the data in. */
export type DataSourceMode =
  /** Files only, read in the browser (or sent to the ETL). */
  | 'files'
  /** The database through the ETL; files replace the tables with the same name. */
  | 'database'
  /** As `database`, with the load filters the DAG's ETL asks for to fill first. */
  | 'database-filtered'

export type MissingTarget = 'data' | 'checks' | 'name' | `param:${string}`

export interface MissingItem {
  key: string
  text: string
  target: MissingTarget
}

export interface DraftExecution {
  instance: any
  config: Record<string, any>
  name: string
  description: string
}

export function useExecutionDraft() {
  const store = useGeneralStore()
  const { t, locale } = useI18n()
  const instanceProcessing = useInstanceProcessing()
  const etlFlow = useEtlFlowController()
  const tableChanges = useTableChanges()
  const keptEdits = createKeptEdits()
  /** Edited tables whose files changed: they are now as the files say, without the edits. */
  const lostEdits = ref<string[]>([])

  /** The user was told about the lost edits. */
  function acknowledgeLostEdits() {
    keptEdits.forget(lostEdits.value)
    lostEdits.value = []
  }

  function forgetEdits() {
    keptEdits.clear()
    lostEdits.value = []
  }

  // ── State ──────────────────────────────────────────────────────────────────

  /** Same shape the review and the store work with (`newExecution`). */
  const execution = reactive<DraftExecution>({
    instance: null,
    config: {},
    name: '',
    description: '',
  })
  /**
   * Values of the load filters, by key. They go to the ETL; one with `inConfig` also goes to
   * `execution.config` under that key.
   */
  const filters = ref<Record<string, unknown>>({})
  const files = ref<File[]>([])
  const loadStatus = ref<LoadStatus>('empty')
  const loadErrors = ref<LoadErrors | null>(null)
  const rawLoadErrors = ref<ErrorObject[] | null>(null)
  const loadWarning = ref<string | null>(null)
  const loadedFileNames = ref<string[]>([])
  /** Serialized load filters the data on screen was brought with; null until loaded. */
  const loadedFilters = ref<string | null>(null)
  /** Name of the execution the data was copied from (relaunch with changes). */
  const fromExecution = ref<string | null>(null)
  const nameProposed = ref(false)
  /** Parameters whose value was read from the loaded data. */
  const fromDataKeys = ref<string[]>([])
  /** Schema errors left by an edit of the data (HTML, from the review). */
  const dataErrors = ref<string | null>(null)

  const checks = reactive({
    status: 'none' as ChecksStatus,
    /** What the last finished run found. While `status` is not a finished one, it is of older data. */
    results: [] as CheckResult[],
    checkedAt: null as Date | null,
    /** Why the last run could not be done, in the backend's words, or null. */
    failure: null as string | null,
    /** Id of the temporary instance the checks run on, or null before the first run. */
    instanceId: null as string | null,
  })
  /** The settings on screen are the ones of the user's last launch of this DAG. */
  const settingsFromLastLaunch = ref(false)

  const launch = reactive({
    running: false,
    step: null as LaunchStep | null,
    executionId: null as string | null,
    /** Why the last launch failed, as the backend put it; cleared by the next attempt. */
    error: null as string | null,
  })

  const { solution, setSolutionFile, setSolutionMode } = useUploadedSolution()

  /** The step of the guided flow on screen. */
  const step = ref<FlowStep>('data')
  /** What was understood from the files read in the browser; null when they were not read here. */
  const reading = ref<DataReading | null>(null)
  /** The files as they were read, before matching: the reading is built again from them. */
  const sources = shallowRef<DataSource[]>([])
  const unreadable = ref<UnreadableFile[]>([])
  const sourceChoices = ref<SourceChoices>({})
  const tableChoices = ref<TableChoices>({})

  /** The ETL review has switches the backend has not been told about yet. */
  const etlNeedsSync = ref(false)
  /** Applies the edits pending in the review; set by whatever shows the tables. */
  let pendingChangesApplier: (() => Promise<boolean>) | null = null
  /** The data with the edits pending in the review in; set by whatever shows the tables. */
  let pendingChangesPreview: (() => Record<string, any> | null) | null = null

  // ── Configuration ──────────────────────────────────────────────────────────

  // Read with optional chaining: an app's `src/app/config.ts` may predate some of these keys.
  const parameters = computed<Record<string, any>>(() => store.appConfig.parameters)
  const etlConfig = computed(() => parameters.value.etl)
  const allConfigFields = computed<any[]>(() => parameters.value.configFields || [])

  const hasEtlBackend = computed(() => getPremiumEtlBackend() !== null)
  const canLoadFromDatabase = computed(
    () =>
      hasEtlBackend.value &&
      Boolean(etlConfig.value?.useEtlBackend && etlConfig.value?.enableLoadFromDb),
  )

  /** The load filters the ETL of the active DAG asks for (`GET /external/frontend-config/`). */
  const dagFilterFields = computed<any[]>(() => store.getLoadFilterFields ?? [])

  /** Options of the load filters fed by a frontend-automation table (`joinFrom`), by key. */
  const filterTableOptions = ref<Record<string, { value: unknown; label: string }[]>>({})

  /**
   * Load filters are asked before the data exists; a relaunch already has its data. A filter fed
   * by a table carries that table's rows as its options.
   */
  const loadFilterFields = computed(() =>
    fromExecution.value
      ? []
      : dagFilterFields.value.map((f) =>
          f.joinFrom ? { ...f, options: filterTableOptions.value[f.key] ?? [] } : f,
        ),
  )

  // The fields come with the backend's answer, and the frontend-automation tables after it; each
  // DAG has its own rows. Only the latest request writes the options.
  let filterOptionsRequest = 0
  watch(
    () =>
      `${store.getSchemaName}#${dagFilterFields.value
        .filter((f) => f.joinFrom)
        .map((f) => `${f.key}=${f.joinFrom}`)
        .join('|')}#${Object.keys(store.getConfigurations?.masterData ?? {}).length}`,
    async () => {
      const request = ++filterOptionsRequest
      const withTable = dagFilterFields.value.filter((f) => f.joinFrom)
      const loaded = await Promise.all(
        withTable.map(async (field) => {
          const options = (await store.fetchTableOptions(field.joinFrom)) ?? []
          return [
            field.key,
            options.map((o: any) => ({ value: o.value, label: String(o.title) })),
          ] as const
        }),
      )
      if (request !== filterOptionsRequest) return
      filterTableOptions.value = Object.fromEntries(loaded)
    },
    { immediate: true },
  )

  const dataSourceMode = computed<DataSourceMode>(() => {
    if (!canLoadFromDatabase.value) return 'files'
    return loadFilterFields.value.length > 0 ? 'database-filtered' : 'database'
  })

  const showParameters = computed(
    () => parameters.value.configFieldsConfig?.showConfigFieldsStep !== false,
  )
  const autoLoadValues = computed(
    () =>
      !showParameters.value &&
      Boolean(parameters.value.configFieldsConfig?.autoLoadValues),
  )

  /** Config keys a load filter fills (`inConfig`): the filter asks them, not the parameters. */
  const filledByFilters = computed(
    () => new Set(loadFilterFields.value.map((f) => f.inConfig).filter(Boolean)),
  )

  /** The parameters the user sets: every config field but the ones a load filter fills. */
  const parameterFields = computed(() =>
    showParameters.value
      ? allConfigFields.value.filter((field) => !filledByFilters.value.has(field.key))
      : [],
  )

  const solvers = computed<string[]>(() => store.getExecutionSolvers ?? [])
  const defaultSolver = computed(
    () => parameters.value.solverConfig?.defaultSolver ?? solvers.value[0],
  )
  /** The solver is only asked when the app lets the user pick and there is a choice. */
  const showSolver = computed(
    () => Boolean(parameters.value.solverConfig?.showSolverStep) && solvers.value.length > 1,
  )

  /** On in the app config, or for one deployment with `isDeveloperMode` in values.json. */
  const developerMode = computed(() =>
    Boolean(parameters.value?.isDeveloperMode || config.isDeveloperMode),
  )
  const blockOnCheckErrors = computed(() =>
    Boolean(parameters.value.enableBlockAdvanceOnCheckErrors),
  )
  const hasChecks = computed(() => {
    const properties = store.schemaConfig?.instanceChecksSchema?.properties
    return Boolean(properties && Object.keys(properties).length > 0)
  })

  const proposeName = computed<ProposeExecutionName>(
    () => parameters.value?.createExecution?.proposeName ?? proposeExecutionName,
  )

  // ── Derived state ──────────────────────────────────────────────────────────

  const isLoaded = computed(() => loadStatus.value === 'loaded')
  /** The files are read in the browser as they are dropped (`readFiles`), with a reading to show. */
  const readsFilesAtOnce = computed(
    () => dataSourceMode.value === 'files' && instanceProcessing.readsInBrowser.value,
  )
  /** How much data there is: tables, and rows (a key/value table counts as one). */
  const dataSize = computed(() => {
    const data = execution.instance?.data as Record<string, any> | null | undefined
    const values = Object.values(data ?? {}).filter((v) => v && typeof v === 'object')
    return {
      tables: values.length,
      rows: values.reduce((n: number, v) => n + (Array.isArray(v) ? v.length : 1), 0),
    }
  })
  /** What of the reading still needs the planner before the data can be used. */
  const readingBlockerCount = computed(() => (reading.value ? readingBlockers(reading.value) : 0))
  const pendingChangesCount = computed(() => tableChanges.totalChangesCount.value)

  /** What the ETL gets from the load filters. */
  const loadFilterValues = computed(() =>
    pickLoadFilterValues(filters.value, loadFilterFields.value),
  )
  const currentFilters = computed(() => JSON.stringify(loadFilterValues.value))
  /** The load filters changed since the data was brought: the data does not reflect them. */
  const filtersChanged = computed(
    () =>
      isLoaded.value &&
      loadFilterFields.value.length > 0 &&
      loadedFilters.value !== null &&
      loadedFilters.value !== currentFilters.value,
  )
  const missingRequiredFilters = computed(() =>
    loadFilterFields.value.filter(
      (field) => field.required && isEmptyConfigValue(field, filters.value[field.key]),
    ),
  )
  /** Files picked that are not part of the data on screen. */
  const filesChanged = computed(
    () =>
      files.value.map((f) => f.name).join('|') !== loadedFileNames.value.join('|'),
  )

  const canLoad = computed(() => {
    if (loadStatus.value === 'loading') return false
    if (files.value.length > 0) return missingRequiredFilters.value.length === 0
    return canLoadFromDatabase.value && missingRequiredFilters.value.length === 0
  })

  const errorCount = computed(() =>
    checks.results.filter((r) => r.kind === 'error').reduce((n, r) => n + r.records.length, 0),
  )
  const warningCount = computed(() =>
    checks.results.filter((r) => r.kind === 'warning').reduce((n, r) => n + r.records.length, 0),
  )

  const missingParameters = computed(() =>
    parameterFields.value.filter(
      (field) => field.required && isEmptyConfigValue(field, execution.config[field.key]),
    ),
  )

  function fieldLabel(field: any): string {
    return configFieldLabel(field, t, locale.value)
  }

  const missing = computed<MissingItem[]>(() => {
    const items: MissingItem[] = []
    if (!isLoaded.value) {
      items.push({
        key: 'data',
        text:
          loadStatus.value === 'error'
            ? t('createExecution.missing.fixData')
            : t('createExecution.missing.data'),
        target: 'data',
      })
    } else if (filtersChanged.value) {
      items.push({ key: 'filters', text: t('createExecution.missing.reload'), target: 'data' })
    } else if (dataErrors.value) {
      items.push({ key: 'data', text: t('createExecution.missing.fixData'), target: 'data' })
    }
    if (blockOnCheckErrors.value && checks.status === 'errors') {
      items.push({
        key: 'checks',
        text: t('createExecution.missing.checkErrors', { count: errorCount.value }, errorCount.value),
        target: 'checks',
      })
    }
    if (!execution.name.trim()) {
      items.push({ key: 'name', text: t('createExecution.missing.name'), target: 'name' })
    }
    for (const field of missingParameters.value) {
      items.push({
        key: `param:${field.key}`,
        text: t('createExecution.missing.parameter', { name: fieldLabel(field) }),
        target: `param:${field.key}`,
      })
    }
    return items
  })

  const canLaunch = computed(
    () =>
      missing.value.length === 0 &&
      !launch.running &&
      !(solution.enabled && !solution.data),
  )

  /** The launched execution as the store follows it (its state updates every few seconds). */
  const launchedExecution = computed(() =>
    launch.executionId
      ? (store.loadedExecutions.find(
          (e: any) => e.executionId === launch.executionId,
        ) ?? null)
      : null,
  )
  const isLaunched = computed(() => launch.executionId !== null)

  /** There is something to lose by leaving. */
  const hasProgress = computed(
    () =>
      !isLaunched.value &&
      (isLoaded.value ||
        files.value.length > 0 ||
        loadStatus.value === 'error' ||
        Boolean(execution.description) ||
        (Boolean(execution.name) && !nameProposed.value)),
  )

  // ── Parameters ─────────────────────────────────────────────────────────────

  const settingsKey = computed(() => launchSettingsKey(store.getSchemaName, session.getUserId()))

  /** The settings the last launch is remembered by: the parameters the user sets, not read from the data. */
  const rememberedFields = computed(() => parameterFields.value.filter((field) => !field.source))

  /** The settings of the last launch that still apply: known parameters, and a solver there is. */
  function lastLaunchSettings(): Record<string, unknown> {
    const stored = readLaunchSettings(settingsKey.value)
    if (!stored) return {}
    const kept: Record<string, unknown> = {}
    for (const field of rememberedFields.value) {
      if (stored[field.key] !== undefined) kept[field.key] = stored[field.key]
    }
    if (showSolver.value && solvers.value.includes(stored.solver as string)) kept.solver = stored.solver
    return kept
  }

  const sameSetting = (one: unknown, other: unknown) =>
    JSON.stringify(one ?? null) === JSON.stringify(other ?? null)

  /** The settings a new execution starts with: the ones of the last launch over the defaults. */
  function seedDefaults() {
    const defaults = seedConfigFieldDefaults(allConfigFields.value, {})
    const seeded = seedConfigFieldDefaults(allConfigFields.value, execution.config)
    if (!seeded.solver) seeded.solver = defaultSolver.value
    const last = lastLaunchSettings()
    let applied = false
    for (const [key, value] of Object.entries(last)) {
      // Only over a value nobody set: the default, or nothing
      const fallback = key === 'solver' ? defaultSolver.value : defaults[key]
      if (!sameSetting(seeded[key], fallback) || sameSetting(value, fallback)) continue
      seeded[key] = value
      applied = true
    }
    execution.config = seeded
    if (applied) settingsFromLastLaunch.value = true
  }

  /** "Back to the defaults": the remembered settings give way to the defaults of the fields. */
  function resetSettingsToDefaults() {
    const next = { ...execution.config }
    for (const field of rememberedFields.value) {
      if (field.default === undefined) delete next[field.key]
      else next[field.key] = field.default
    }
    if (showSolver.value) next.solver = defaultSolver.value
    execution.config = next
    settingsFromLastLaunch.value = false
  }

  function rememberLaunchSettings() {
    const values: Record<string, unknown> = {}
    for (const field of rememberedFields.value) {
      const value = execution.config[field.key]
      if (!isEmptyConfigValue(field, value)) values[field.key] = value
    }
    if (showSolver.value && execution.config.solver) values.solver = execution.config.solver
    writeLaunchSettings(settingsKey.value, values)
  }

  /** Writes the value of a filter with `inConfig` to the execution config; empty, it leaves it out. */
  function copyFilterToConfig(field: any, value: unknown) {
    if (!field.inConfig) return
    const { [field.inConfig]: _previous, ...rest } = execution.config
    execution.config = isEmptyConfigValue(field, value)
      ? rest
      : { ...rest, [field.inConfig]: value }
  }

  /**
   * The load filters of the active DAG with their values: the ones they had while the DAG still
   * asks them, the defaults otherwise.
   */
  function seedFilters() {
    const fields = dagFilterFields.value
    const kept = Object.fromEntries(
      fields
        .filter((field) => filters.value[field.key] !== undefined)
        .map((field) => [field.key, filters.value[field.key]]),
    )
    filters.value = seedConfigFieldDefaults(fields, kept)
    for (const field of fields) copyFilterToConfig(field, filters.value[field.key])
  }

  function setParameter(key: string, value: unknown) {
    execution.config = { ...execution.config, [key]: value }
    fromDataKeys.value = fromDataKeys.value.filter((k) => k !== key)
  }

  function setFilter(key: string, value: unknown) {
    filters.value = { ...filters.value, [key]: value }
    const field = dagFilterFields.value.find((f) => f.key === key)
    if (field) copyFilterToConfig(field, value)
  }

  function setName(name: string) {
    execution.name = name
    nameProposed.value = false
  }

  function setDescription(description: string) {
    execution.description = description
  }

  /** Parameters that come from the data take its values (all of them when they are hidden). */
  function settleParametersFromData(instanceData: Record<string, any> | null) {
    if (autoLoadValues.value) {
      execution.config = resolveAllConfigFieldValues(
        allConfigFields.value,
        execution.config,
        instanceData,
      )
      fromDataKeys.value = []
      return
    }
    const result = applySourceConfigFieldValues(
      allConfigFields.value,
      execution.config,
      instanceData,
    )
    execution.config = result.config
    fromDataKeys.value = result.fromData
  }

  /** The label of `value` among the options of a load filter field. */
  function optionLabel(field: any, value: unknown) {
    return (field.options ?? []).find((o: any) => o.value === value)?.label
  }

  function filterLabels(): string[] {
    return loadFilterFields.value
      .filter((field: any) => field.type === 'select' || field.options?.length)
      .map((field) => {
        const value = filters.value[field.key]
        const labelOf = (v: unknown) => optionLabel(field, v)
        if (Array.isArray(value)) {
          const labels = value.map(labelOf).filter((label) => label !== undefined)
          return labels.length > 0 ? pickedSummary(labels.map(String)) : ''
        }
        const label = labelOf(value)
        return label === undefined ? '' : String(label)
      })
  }

  function proposeNameNow() {
    if (execution.name && !nameProposed.value) return
    execution.name = proposeName.value({
      fileNames: loadedFileNames.value,
      filterLabels: filterLabels(),
      fromExecution: fromExecution.value,
      date: new Date(),
      locale: locale.value,
      t,
    })
    nameProposed.value = true
  }

  // ── Loading the data ───────────────────────────────────────────────────────

  function addFiles(picked: File[]) {
    const names = new Set(picked.map((f) => f.name))
    files.value = [...files.value.filter((f) => !names.has(f.name)), ...picked]
    if (loadStatus.value === 'error') clearLoadErrors()
  }

  function removeFile(index: number) {
    files.value = files.value.filter((_, i) => i !== index)
    if (loadStatus.value === 'error' && files.value.length === 0) clearLoadErrors()
  }

  function clearLoadErrors() {
    loadStatus.value = execution.instance ? 'loaded' : 'empty'
    loadErrors.value = null
    rawLoadErrors.value = null
  }

  function onLoaded(result: ProcessingResult) {
    if (!result.success || !result.instance) {
      rawLoadErrors.value = result.rawErrors ?? null
      loadErrors.value = result.rawErrors?.length
        ? groupLoadErrors(
            result.rawErrors,
            store.schemaConfig?.instanceSchema,
            null,
            t,
          )
        : singleLoadError(result.errors || t('projectExecution.steps.step3.loadInstance.unexpectedError'), t)
      loadStatus.value = 'error'
      return
    }

    tableChanges.clearAllChanges()
    etlFlow.reset()
    execution.instance = result.instance
    loadedFileNames.value = files.value.map((f) => f.name)
    loadedFilters.value = currentFilters.value
    loadWarning.value = result.warning ?? null
    loadErrors.value = null
    rawLoadErrors.value = null
    dataErrors.value = null
    fromExecution.value = null
    loadStatus.value = 'loaded'
    if (result.rawData) {
      etlFlow.initializeFromEtlResponse(result.rawData)
    }
    etlNeedsSync.value = etlFlow.isActive.value
    resetChecks()
    settleParametersFromData(result.instance.data)
    proposeNameNow()
  }

  /** Brings the data in: the picked files, or the database when there are none. */
  async function load() {
    if (!canLoad.value) return
    clearReading()
    forgetEdits()
    loadStatus.value = 'loading'
    loadWarning.value = null
    try {
      const result =
        files.value.length > 0
          ? await instanceProcessing.processFiles(files.value, loadFilterValues.value)
          : await instanceProcessing.processFromDb(loadFilterValues.value)
      onLoaded(result)
    } catch (error) {
      onLoaded({
        success: false,
        instance: null,
        errors: error instanceof Error ? error.message : String(error),
        rawErrors: null,
      })
    }
  }

  // ── Reading the files as they are dropped ──────────────────────────────────

  function clearReading() {
    reading.value = null
    sources.value = []
    unreadable.value = []
  }

  function dropData() {
    tableChanges.clearAllChanges()
    etlFlow.reset()
    execution.instance = null
    loadErrors.value = null
    rawLoadErrors.value = null
    dataErrors.value = null
    etlNeedsSync.value = false
    resetChecks()
  }

  /**
   * Matches what was read to the tables and, when nothing needs the planner, makes it the data.
   * With `advance`, data that needs no look goes straight to the review. The edits made to the
   * tables whose files did not change stay.
   */
  async function settleReading(advance: boolean) {
    const request = ++readRequest
    collectEdits()
    lostEdits.value = []
    const result = readData(
      sources.value,
      store.schemaConfig?.instanceSchema,
      sourceChoices.value,
      tableChoices.value,
    )
    reading.value = { ...result.reading, unreadable: unreadable.value }
    if (readingBlockers(reading.value) > 0) {
      dropData()
      loadStatus.value = unreadable.value.length > 0 ? 'error' : 'empty'
      step.value = 'data'
      return
    }
    loadStatus.value = 'loading'
    let loaded: ProcessingResult
    let lost: string[] = []
    let asLoaded: Record<string, any> = {}
    try {
      const fromFiles = JSON.stringify(result.data)
      loaded = await instanceProcessing.instanceFromData(JSON.parse(fromFiles))
      if (loaded.success && loaded.instance) {
        asLoaded = JSON.parse(JSON.stringify(loaded.instance.data))
        const merged = keptEdits.merge(result.data)
        lost = merged.lost
        if (merged.kept.length > 0) {
          const edited = await instanceProcessing.instanceFromData({
            ...JSON.parse(fromFiles),
            ...Object.fromEntries(merged.kept.map((table) => [table, merged.data[table]])),
          })
          // Edits that break the schema cannot be reviewed there: the data stays as the files say
          if (edited.success && edited.instance) loaded = edited
          else lost = [...lost, ...merged.kept]
        }
      }
    } catch (error) {
      loaded = {
        success: false,
        instance: null,
        errors: error instanceof Error ? error.message : String(error),
        rawErrors: null,
      }
    }
    if (request !== readRequest) return
    if (loaded.success) keptEdits.setLoaded(result.data, asLoaded)
    else dropData()
    lostEdits.value = lost
    onLoaded(loaded)
    step.value =
      isLoaded.value && advance && readingPassesByItself(reading.value) ? 'review' : 'data'
  }

  /**
   * While data loads its tables are not on screen, and the edits not applied yet are only known
   * there: they are collected before the loading starts.
   */
  function collectEdits() {
    if (loadStatus.value === 'loaded') keptEdits.collect(currentData())
  }

  let readRequest = 0
  async function readNow() {
    collectEdits()
    if (files.value.length === 0) {
      readRequest++
      clearReading()
      dropData()
      forgetEdits()
      loadStatus.value = 'empty'
      loadedFileNames.value = []
      step.value = 'data'
      return
    }
    if (!readsFilesAtOnce.value) {
      await load()
      if (isLoaded.value) step.value = 'review'
      return
    }
    const request = ++readRequest
    loadStatus.value = 'loading'
    loadWarning.value = null
    const read = await instanceProcessing.readSources(files.value)
    if (request !== readRequest) return
    sources.value = read.sources
    unreadable.value = read.unreadable
    await settleReading(true)
  }

  /**
   * Takes the files and reads them at once: added to the ones there are (a file with the same
   * name replaces it), or, with `replace`, instead of them. Where the files go to the ETL they
   * are loaded as `load()` does. Without files, it reads the current ones again.
   */
  async function readFiles(picked: File[] = [], options: { replace?: boolean } = {}) {
    if (options.replace) {
      files.value = [...picked]
      sourceChoices.value = {}
      tableChoices.value = {}
      fromExecution.value = null
      forgetEdits()
    } else if (picked.length > 0) {
      addFiles(picked)
    }
    await readNow()
  }

  /** Takes a file out and reads the rest again. */
  async function removeFileAndRead(name: string) {
    files.value = files.value.filter((file) => file.name !== name)
    await readNow()
  }

  /** The user says which table a source is (`table`), or leaves it out (null). */
  async function matchSource(id: string, table: string | null) {
    sourceChoices.value = { ...sourceChoices.value, [id]: table }
    await settleReading(false)
  }

  /** Back to what the reading proposed for the source. */
  async function undoSourceChoice(id: string) {
    const { [id]: _undone, ...rest } = sourceChoices.value
    sourceChoices.value = rest
    await settleReading(false)
  }

  /** For a table that came from several sources: `'join'`, or the id of the only one to use. */
  async function chooseTableSource(table: string, choice: TableChoice) {
    tableChoices.value = { ...tableChoices.value, [table]: choice }
    await settleReading(false)
  }

  /** Moves to a step of the guided flow; the review and the launch need data. */
  function goToStep(target: FlowStep): boolean {
    if (target !== 'data' && !isLoaded.value) return false
    step.value = target
    return true
  }

  /** The review replaced the instance (edits saved, Excel uploaded). */
  function setInstance(instance: any) {
    execution.instance = instance
    dataErrors.value = null
    markChecksStale()
    if (etlFlow.isActive.value) etlNeedsSync.value = true
    if (!autoLoadValues.value) return
    execution.config = resolveAllConfigFieldValues(
      allConfigFields.value,
      execution.config,
      instance?.data,
    )
  }

  function setDataErrors(errors: string | null) {
    dataErrors.value = errors
  }

  function registerPendingChangesApplier(apply: (() => Promise<boolean>) | null) {
    pendingChangesApplier = apply
  }

  /**
   * Whatever shows the tables registers how the data reads with the edits not applied yet in, so
   * the checks look at what is on screen without applying anything.
   */
  function registerPendingChangesPreview(preview: (() => Record<string, any> | null) | null) {
    pendingChangesPreview = preview
  }

  async function applyPendingChanges(): Promise<boolean> {
    if (!tableChanges.hasChanges.value) return true
    if (!pendingChangesApplier) return false
    return pendingChangesApplier()
  }

  /** The user changed an origin switch of the ETL review. */
  function markEtlChanged() {
    etlNeedsSync.value = true
    markChecksStale()
  }

  /** Sends the ETL review to the backend, whose result becomes the data; throws why it failed. */
  async function syncEtl(): Promise<void> {
    if (!etlNeedsSync.value || !etlFlow.isActive.value || !execution.instance?.data) {
      etlNeedsSync.value = false
      return
    }
    let result: Awaited<ReturnType<typeof etlFlow.submitUpdate>>
    try {
      result = await etlFlow.submitUpdate(execution.instance.data)
    } catch (error) {
      throw new Error(
        error instanceof Error && error.message ? error.message : t('createExecution.snackbar.syncError'),
      )
    }
    const { Instance } = store.appConfig
    const schemas = store.getSchemaConfig
    execution.instance = new Instance(
      null,
      result.data,
      schemas.instanceSchema,
      schemas.instanceChecksSchema,
      store.getSchemaName,
    )
    etlFlow.reset()
    etlNeedsSync.value = false
    if (result.warning) loadWarning.value = result.warning
  }

  // ── Checks ─────────────────────────────────────────────────────────────────
  //
  // The checks run in the backend, on an instance. The draft keeps one temporary instance for
  // them: created by the first run, updated by the next ones, deleted with the data it holds.
  // Every run has a number; only the answer of the latest one is shown, so what the screen says is
  // never about data that is no longer there.

  const instances = new InstanceRepository()
  const executions = new ExecutionRepository()

  /** Number of the latest run; any change of the data moves it on, which drops the run in flight. */
  let checksRun = 0
  /** The temporary instance: its DAG, and the data it holds as it was sent (JSON). */
  let checkInstance: { id: string; schema: string; sent: string } | null = null
  /** Moves on when the temporary instance is let go, so one still being created is deleted. */
  let checkInstanceEpoch = 0
  /** The calls that write the temporary instance, one after the other. */
  let storing: Promise<unknown> = Promise.resolve()
  let rerunTimer: ReturnType<typeof setTimeout> | null = null
  let limitTimer: ReturnType<typeof setTimeout> | null = null

  /** The checks run by themselves: there is data to look at on screen and nothing to do first. */
  const autoChecks = computed(
    () =>
      hasChecks.value &&
      isLoaded.value &&
      step.value !== 'data' &&
      !etlNeedsSync.value &&
      !launch.running &&
      !isLaunched.value,
  )

  /** The data as the screen shows it: with the edits not applied yet in. */
  function currentData(): Record<string, any> | null {
    const data = execution.instance?.data
    if (!data) return null
    return (tableChanges.hasChanges.value && pendingChangesPreview?.()) || data
  }

  /** The data as the backend gets it, as JSON; null without data. */
  function dataBody(): string | null {
    const data = currentData()
    return data ? JSON.stringify(instances.dataForBackend(data)) : null
  }

  function cancelRerun() {
    if (rerunTimer !== null) clearTimeout(rerunTimer)
    rerunTimer = null
  }

  function clearLimit() {
    if (limitTimer !== null) clearTimeout(limitTimer)
    limitTimer = null
  }

  function scheduleRerun() {
    cancelRerun()
    if (!autoChecks.value) return
    rerunTimer = setTimeout(() => {
      rerunTimer = null
      if (autoChecks.value && checks.status === 'stale') void startChecks()
    }, CHECKS_RERUN_DELAY_MS)
  }

  /** Lets the temporary instance go without deleting it: an execution took it. */
  function adoptCheckInstance() {
    checkInstanceEpoch++
    checkInstance = null
    checks.instanceId = null
  }

  /** Deletes the temporary instance, once whatever is writing it has finished. */
  function deleteCheckInstance() {
    const gone = checkInstance
    adoptCheckInstance()
    if (!gone) return
    storing = storing
      .then(() => instances.deleteInstance(gone.id))
      .catch(() => undefined)
  }

  /**
   * Puts the data in the temporary instance (created the first time, updated after) and resolves
   * its id; null when the run was dropped meanwhile. Throws why the backend did not take the data.
   */
  function storeCheckData(body: string, isCurrent: () => boolean): Promise<string | null> {
    const stored = storing.then(async () => {
      if (!isCurrent()) return null
      const data = JSON.parse(body)
      if (checkInstance) {
        if (checkInstance.sent === body) return checkInstance.id
        const status = await instances.updateInstance(checkInstance.id, {
          data,
          ...(execution.name ? { name: execution.name } : {}),
        })
        if (status === 200) {
          if (checkInstance) checkInstance.sent = body
          return checkInstance?.id ?? null
        }
        if (status !== 404) throw new Error(t('projectExecution.snackbar.instanceCreationError'))
        // Somebody deleted it: a new one takes its place
        adoptCheckInstance()
      }
      const epoch = checkInstanceEpoch
      const created = await instances.createInstance({
        instance: { data },
        name:
          execution.name ||
          `${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}_check`,
      })
      if (!created?.id) throw new Error(t('projectExecution.snackbar.instanceCreationError'))
      if (epoch !== checkInstanceEpoch) {
        // The data it was for is gone while it was being created
        void instances.deleteInstance(created.id).catch(() => undefined)
        return null
      }
      checkInstance = { id: created.id, schema: created.schema ?? store.getSchemaName, sent: body }
      checks.instanceId = created.id
      return created.id as string
    })
    storing = stored.catch(() => undefined)
    return stored
  }

  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

  /** Runs the checks on the data on screen. Only the latest run says how it ended. */
  async function startChecks(): Promise<void> {
    const body = dataBody()
    if (body === null) return
    const run = ++checksRun
    const isCurrent = () => run === checksRun
    cancelRerun()
    clearLimit()
    checks.status = 'queued'
    checks.failure = null
    limitTimer = setTimeout(() => {
      limitTimer = null
      if (!isCurrent()) return
      // Whatever answers after this is not waited for
      checksRun++
      checks.status = 'timeout'
    }, CHECKS_TIME_LIMIT_MS)

    try {
      const instanceId = await storeCheckData(body, isCurrent)
      if (!isCurrent() || !instanceId) return
      // The checks run under the DAG of the instance, which the backend says when it creates it
      const started = await instances.launchInstanceDataChecks(
        instanceId,
        checkInstance?.schema ?? store.getSchemaName,
        execution.config,
      )
      if (!isCurrent()) return
      if (!started?.id) throw new Error(t('projectExecution.snackbar.instanceDataChecksError'))

      let state: number | null = null
      for (;;) {
        // The backend may not know for a moment (it asks the orchestrator): it is asked again
        state = await executions.getExecutionStatus(started.id).catch(() => null)
        if (!isCurrent()) return
        if (state !== null && !isExecutionActive(state)) break
        if (state === ExecutionState.Running) checks.status = 'running'
        await wait(CHECKS_POLL_MS)
        if (!isCurrent()) return
      }
      if (FAILED_STATES.includes(state)) throw new Error('')

      const found = await instances.getInstanceChecks(instanceId)
      if (!isCurrent()) return
      checks.results = checkResultsOf(
        store.schemaConfig?.instanceChecksSchema?.properties ?? {},
        found,
        t('createExecution.checks.value'),
      )
      checks.checkedAt = new Date()
      checks.status = errorCount.value > 0 ? 'errors' : warningCount.value > 0 ? 'warnings' : 'ok'
      clearLimit()
    } catch (error) {
      if (!isCurrent()) return
      clearLimit()
      checks.status = 'failed'
      checks.failure = error instanceof Error && error.message ? error.message : null
    }
  }

  /** The data is another one: nothing is known about it, and the temporary instance goes. */
  function resetChecks() {
    checksRun++
    cancelRerun()
    clearLimit()
    checks.status = 'none'
    checks.results = []
    checks.checkedAt = null
    checks.failure = null
    deleteCheckInstance()
  }

  /**
   * The data changed: what the checks said is about the data before. The run in flight is dropped
   * and, where the checks run by themselves, they run again after a moment without changes.
   */
  function markChecksStale() {
    if (checks.status === 'none') return
    checksRun++
    clearLimit()
    checks.status = 'stale'
    scheduleRerun()
  }

  /**
   * "Check" / "Check again": runs the checks now. Where the tables give no preview of the edits
   * not applied yet, they are applied first; an ETL review is sent to the backend first.
   */
  async function runChecks() {
    if (!isLoaded.value || checks.status === 'queued' || checks.status === 'running') return
    if (!pendingChangesPreview && !(await applyPendingChanges())) return
    try {
      await syncEtl()
    } catch (error) {
      showSnackbar((error as Error).message, 'error')
      return
    }
    await startChecks()
  }

  // They start by themselves when the review shows, and again after the data changed
  watch(
    () => [autoChecks.value, checks.status] as const,
    ([auto, status]) => {
      if (!auto) {
        cancelRerun()
        return
      }
      if (status === 'none') void startChecks()
      else if (status === 'stale' && rerunTimer === null) scheduleRerun()
    },
    { immediate: true },
  )

  // An edit waiting to be applied changes the data on screen all the same
  watch(
    () => [tableChanges.pendingChanges.value, tableChanges.pendingCreates.value, tableChanges.pendingDeletes.value],
    () => markChecksStale(),
    { deep: true },
  )

  // ── Launch ─────────────────────────────────────────────────────────────────

  /** Creates the execution and starts following it; resolves whether it was created. */
  async function launchExecution(): Promise<boolean> {
    if (!canLaunch.value) return false
    launch.running = true
    launch.error = null
    try {
      if (!(await applyPendingChanges())) return false
      if (etlNeedsSync.value) {
        launch.step = 'sync'
        await syncEtl()
      }
      launch.step = solution.enabled ? 'solution' : 'execution'
      // The temporary instance of the checks holds this very data: the execution takes it
      const reused = !execution.instance?.id && checkInstance !== null && checkInstance.sent === dataBody()
      const created = await store.createExecution(
        (reused ? { ...execution, instance: { id: checkInstance!.id } } : execution) as any,
        solution.enabled ? '?run=0' : '',
      )
      if (!created) throw new Error(t('projectExecution.snackbar.errorCreate'))
      if (solution.enabled) {
        const uploaded = await store.uploadSolutionData(created.id, solution.data)
        if (!uploaded) throw new Error(t('projectExecution.steps.step8.developerMode.uploadError'))
      }
      await store.fetchLoadedExecution(created.id)
      launch.executionId = created.id
      // Nothing waits for the checks any more; their instance goes unless the execution took it
      checksRun++
      cancelRerun()
      if (reused) adoptCheckInstance()
      else deleteCheckInstance()
      rememberLaunchSettings()
      await discardDraft()
      return true
    } catch (error) {
      launch.error =
        error instanceof Error && error.message
          ? error.message
          : t('projectExecution.snackbar.errorCreate')
      return false
    } finally {
      launch.running = false
      launch.step = null
    }
  }

  // ── Starting points ────────────────────────────────────────────────────────

  /** Back to an empty execution ("Launch another"). */
  function reset() {
    tableChanges.clearAllChanges()
    etlFlow.reset()
    execution.instance = null
    execution.config = {}
    execution.name = ''
    execution.description = ''
    filters.value = {}
    files.value = []
    loadStatus.value = 'empty'
    loadErrors.value = null
    rawLoadErrors.value = null
    loadWarning.value = null
    loadedFileNames.value = []
    loadedFilters.value = null
    fromExecution.value = null
    nameProposed.value = false
    fromDataKeys.value = []
    dataErrors.value = null
    etlNeedsSync.value = false
    resetChecks()
    readRequest++
    clearReading()
    forgetEdits()
    sourceChoices.value = {}
    tableChoices.value = {}
    step.value = 'data'
    launch.executionId = null
    launch.error = null
    solution.enabled = false
    void setSolutionFile(null)
    settingsFromLastLaunch.value = false
    seedDefaults()
    seedFilters()
  }

  /** An editable copy of a loaded execution: its data, parameters and name ("relaunch"). */
  function startFrom(loaded: any) {
    reset()
    const instance = loaded?.experiment?.instance ?? loaded?.instance
    if (!instance) return
    fromExecution.value = loaded.name ?? null
    execution.instance = instance
    execution.description = loaded.description ?? ''
    execution.config = { ...execution.config, ...(loaded.config ?? {}) }
    settingsFromLastLaunch.value = false
    // Without a solver to pick, the execution runs with the app's default one.
    if (!parameters.value.solverConfig?.showSolverStep) execution.config.solver = defaultSolver.value
    loadStatus.value = 'loaded'
    step.value = 'review'
    proposeNameNow()
  }

  // ── Draft ──────────────────────────────────────────────────────────────────

  const key = computed(() => draftKey(store.getSchemaName, session.getUserId()))

  async function saveDraft(): Promise<boolean> {
    const draft: ExecutionDraft = {
      savedAt: new Date().toISOString(),
      name: execution.name,
      description: execution.description,
      config: JSON.parse(JSON.stringify(execution.config)),
      filters: JSON.parse(JSON.stringify(filters.value)),
      instanceData: execution.instance?.data
        ? JSON.parse(JSON.stringify(execution.instance.data))
        : null,
      files: [...files.value],
      loadedFileNames: [...loadedFileNames.value],
      loadedFilters: loadedFilters.value ? JSON.parse(loadedFilters.value) : null,
      fromExecution: fromExecution.value,
      step: step.value,
      sourceChoices: { ...sourceChoices.value },
      tableChoices: { ...tableChoices.value },
      pendingChanges: tableChanges.snapshotState(),
      keptEdits: keptEdits.snapshot(),
      pendingChangesCount: pendingChangesCount.value,
      etlReview:
        etlFlow.isActive.value && etlFlow.state.initialData
          ? JSON.parse(
              JSON.stringify({
                initialData: etlFlow.state.initialData,
                tableSwitches: etlFlow.state.tableSwitches,
                parameterSwitches: etlFlow.state.parameterSwitches,
              }),
            )
          : null,
    }
    return writeExecutionDraft(key.value, draft)
  }

  function readDraft(): Promise<ExecutionDraft | null> {
    return readExecutionDraft(key.value)
  }

  function discardDraft() {
    return deleteExecutionDraft(key.value)
  }

  /** Puts a saved draft back on screen, ETL review included. */
  async function resumeDraft(draft: ExecutionDraft) {
    reset()
    execution.name = draft.name
    execution.description = draft.description
    execution.config = { ...execution.config, ...draft.config }
    settingsFromLastLaunch.value = false
    filters.value = { ...filters.value, ...(draft.filters ?? {}) }
    files.value = draft.files ?? []
    fromExecution.value = draft.fromExecution
    nameProposed.value = false
    sourceChoices.value = { ...(draft.sourceChoices ?? {}) }
    tableChoices.value = { ...(draft.tableChoices ?? {}) }
    if (draft.instanceData) {
      const { Instance } = store.appConfig
      const schemas = store.getSchemaConfig
      execution.instance = new Instance(
        null,
        draft.instanceData,
        schemas.instanceSchema,
        schemas.instanceChecksSchema,
        store.getSchemaName,
      )
      loadedFileNames.value = draft.loadedFileNames ?? []
      loadedFilters.value = draft.loadedFilters ? JSON.stringify(draft.loadedFilters) : null
      loadStatus.value = 'loaded'
      step.value = draft.step ?? 'data'
      tableChanges.restoreState(draft.pendingChanges as any)
      keptEdits.restore(draft.keptEdits)
      if (draft.etlReview) {
        etlFlow.initializeFromEtlResponse(draft.etlReview.initialData)
        Object.assign(etlFlow.state.tableSwitches, draft.etlReview.tableSwitches)
        Object.assign(etlFlow.state.parameterSwitches, draft.etlReview.parameterSwitches)
        etlNeedsSync.value = etlFlow.isActive.value
      }
    }
    await discardDraft()
  }

  // The parameters list can arrive after the flow mounts (schema loaded later), and the load
  // filters change with the DAG.
  watch(allConfigFields, seedDefaults, { immediate: true })
  watch(dagFilterFields, seedFilters, { immediate: true })

  /** Whether the launched execution is still queued or running. */
  const launchedRunning = computed(() => {
    return isExecutionActive(launchedExecution.value?.state)
  })

  // The review's origin switches changed: the backend has to hear about it before the checks
  // and the launch, and the checks no longer describe the data.
  watch(
    () => [etlFlow.state.tableSwitches, etlFlow.state.parameterSwitches],
    () => {
      if (etlFlow.isActive.value) markEtlChanged()
    },
    { deep: true },
  )

  /** The ETL flow the review shows and sets the origin switches of; null without an ETL review. */
  const etlReviewFlow = computed(() => (etlFlow.isActive.value ? etlFlow : null))

  const controller = reactive({
    // state
    execution,
    filters,
    files,
    loadStatus,
    loadErrors,
    rawLoadErrors,
    loadWarning,
    loadedFileNames,
    fromExecution,
    nameProposed,
    fromDataKeys,
    dataErrors,
    checks,
    settingsFromLastLaunch,
    launch,
    solution,
    step,
    reading,
    etlFlow: markRaw(etlFlow),
    etlReviewFlow,
    etlNeedsSync,
    // configuration
    /** File extensions the data can be loaded from (e.g. `['xlsx', 'csv']`). */
    acceptedExtensions: instanceProcessing.supportedExtensions,
    dataSourceMode,
    canLoadFromDatabase,
    loadFilterFields,
    parameterFields,
    showParameters,
    showSolver,
    solvers,
    defaultSolver,
    developerMode,
    blockOnCheckErrors,
    hasChecks,
    // derived
    isLoaded,
    readsFilesAtOnce,
    dataSize,
    readingBlockerCount,
    canLoad,
    filtersChanged,
    filesChanged,
    missingRequiredFilters,
    pendingChangesCount,
    errorCount,
    warningCount,
    missing,
    canLaunch,
    lostEdits,
    isLaunched,
    launchedExecution,
    launchedRunning,
    hasProgress,
    // actions
    addFiles,
    removeFile,
    setFilter,
    load,
    readFiles,
    removeFileAndRead,
    matchSource,
    undoSourceChoice,
    chooseTableSource,
    goToStep,
    setInstance,
    setDataErrors,
    registerPendingChangesApplier,
    registerPendingChangesPreview,
    applyPendingChanges,
    loadedTable: keptEdits.loadedTable,
    acknowledgeLostEdits,
    markEtlChanged,
    setParameter,
    setName,
    setDescription,
    resetSettingsToDefaults,
    runChecks,
    setSolutionMode,
    setSolutionFile,
    launchExecution,
    reset,
    startFrom,
    saveDraft,
    readDraft,
    discardDraft,
    resumeDraft,
  })

  // Anything outside the flow (an assistant) finds the draft on screen through this.
  publishActiveExecutionDraft(controller)
  if (getCurrentScope()) {
    // A closed or reloaded tab disposes nothing: the temporary instance is deleted here
    let deletedOnHide = false
    const onPageHide = () => {
      deletedOnHide = checkInstance !== null
      cancelRerun()
      deleteCheckInstance()
    }
    // The browser can bring the page back as it was: the checks then need an instance again
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && deletedOnHide) markChecksStale()
      deletedOnHide = false
    }
    globalThis.addEventListener('pagehide', onPageHide)
    globalThis.addEventListener('pageshow', onPageShow)
    onScopeDispose(() => {
      globalThis.removeEventListener('pagehide', onPageHide)
      globalThis.removeEventListener('pageshow', onPageShow)
      withdrawActiveExecutionDraft(controller)
      // The flow is gone: nobody waits for the checks, and their instance goes with it
      checksRun++
      cancelRerun()
      deleteCheckInstance()
    })
  }

  return controller
}

export type ExecutionDraftController = ReturnType<typeof useExecutionDraft>
