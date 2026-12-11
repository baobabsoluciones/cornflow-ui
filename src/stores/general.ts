import { defineStore, acceptHMRUpdate } from 'pinia'
import { markRaw } from 'vue'
import session from '@cornflow-ui/core/services/AuthService'
import appConfig from '@/app/config'
import config from '@cornflow-ui/core/config'
import { mainLogo as logo, fullLogo } from '@cornflow-ui/core/utils/assets'
import { ExecutionState, isExecutionActive } from '@cornflow-ui/core/utils/executionStates'

import { SchemaConfig } from '@cornflow-ui/core/models/SchemaConfig'
import { Execution } from '@cornflow-ui/core/models/Execution'
import { LoadedExecution } from '@cornflow-ui/core/models/LoadedExecution'

import SchemaRepository from '@cornflow-ui/core/repositories/SchemaRepository'
import UserRepository from '@cornflow-ui/core/repositories/UserRepository'
import ExecutionRepository from '@cornflow-ui/core/repositories/ExecutionRepository'
import InstanceRepository from '@cornflow-ui/core/repositories/InstanceRepository'
import LicenceRepository from '@cornflow-ui/core/repositories/LicenceRepository'
import VersionRepository from '@cornflow-ui/core/repositories/VersionRepository'
import {
  runPremiumInitialDataHooks,
  runPremiumActiveSchemaChangedHooks,
  loadPremiumMasterDataConfig,
} from '@cornflow-ui/core/plugins/extensions'
import RoleRepository from '@cornflow-ui/core/repositories/RoleRepository'
import WarningsRepository from '@cornflow-ui/core/repositories/WarningsRepository'
import FrontendConfigRepository from '@cornflow-ui/core/repositories/FrontendConfigRepository'
import {
  loadFilterFieldsOfDag,
  type FrontendConfig,
} from '@cornflow-ui/core/utils/frontendConfig'
import TableRepository from '@cornflow-ui/core/repositories/TableRepository'
import type { Warning } from '@cornflow-ui/core/repositories/WarningsRepository'
import type { ExecutionTab } from '@cornflow-ui/core/types/extension'

import { toUTCDayBoundary } from '@cornflow-ui/core/utils/date'

// Import utility functions
import {
  ConfigurationData,
  AutomationSectionDef,
  AutomationGroupDef,
} from '@cornflow-ui/core/types/frontendAutomation'
import { TableSchema } from '@cornflow-ui/core/config/views'
import { i18n, locale } from '@cornflow-ui/core/plugins/i18n'
import { showSnackbar } from '@cornflow-ui/core/services/SnackbarService'
import {
  resolveTableConfigTitles,
  getExecutionConfigFromSchemaConfig,
  mergeAppConfigFields,
  normalizeGetListResponseToRows,
  parseJoinFrom,
  transformJsonSchemaToAutomationFormat,
  type ExecutionConfigField,
} from '@cornflow-ui/core/utils/schemaUtils'
import type {
  ExecutionFilter,
  ExecutionFilterValues,
  TableOption,
} from '@cornflow-ui/core/types/executionFilters'
import {
  readExecutionFilters,
  hasFilterValue,
  toFilterQueryParams,
} from '@cornflow-ui/core/utils/executionFilters'
import {
  filterTablesByUserSchemas,
  filterTablesByCurrentSchema,
} from '@cornflow-ui/core/services/FrontendAutomationService'
import { hasAnyChecksData } from '@cornflow-ui/core/utils/dataChecks'
import {
  cloneConfigValue,
  resolveSchemaParameters,
  type SchemaOverrides,
} from '@cornflow-ui/core/utils/schemaOverrides'

export type HistoricalBannerMode =
  | 'idle'
  | 'creating'
  | 'data_check'
  | 'polling'
  | 'done'
  | 'checks_error'
  | 'checks_warning'
  | 'error'

export interface HistoricalState {
  execution: LoadedExecution | null
  dateRange: { from: string; to: string }
  bannerMode: HistoricalBannerMode
  executionId: string | null
  errorMessage: string | null
  checksData: Record<string, any[]> | null
  /** Keys of check tables defined as is_warning:true in the schema (warnings only, not errors). */
  checksWarningKeys: string[] | null
}

function extractWarningKeysFromSchema(solutionChecksSchema: any): string[] {
  if (!solutionChecksSchema?.properties) return []
  return Object.entries(solutionChecksSchema.properties)
    .filter(([, prop]: [string, any]) => prop?.is_warning === true)
    .map(([key]) => key)
}

function buildNonEmptyChecksMap(dataChecks: any): Record<string, any[]> {
  const checksMap: Record<string, any[]> = {}
  if (dataChecks && typeof dataChecks === 'object') {
    for (const [key, val] of Object.entries(dataChecks)) {
      if (Array.isArray(val) && val.length > 0) {
        checksMap[key] = val
      }
    }
  }
  return checksMap
}

const HISTORICAL_POLL_MS = 4000
let historicalPollTimer: ReturnType<typeof setTimeout> | null = null

// Module-scoped mirror of the store's auto-load interval so it can be cleared
// on hot-module replacement (see the `import.meta.hot` block at the bottom).
// Without this, Vite HMR leaves the previous module's `setInterval` running
// during development, stacking up zombie pollers that flood the backend.
let autoLoadPollTimer: ReturnType<typeof setInterval> | null = null

function clearHistoricalPollTimer() {
  if (historicalPollTimer) {
    clearTimeout(historicalPollTimer)
    historicalPollTimer = null
  }
}

/** sessionStorage key of the DAG the session works on (only with several DAGs). */
const ACTIVE_SCHEMA_STORAGE_KEY = 'activeSchema'

function readStoredActiveSchema(): string | null {
  try {
    return sessionStorage.getItem(ACTIVE_SCHEMA_STORAGE_KEY)
  } catch {
    return null
  }
}

function storeActiveSchema(schema: string): void {
  try {
    sessionStorage.setItem(ACTIVE_SCHEMA_STORAGE_KEY, schema)
  } catch {
    /* storage unavailable: the choice lasts until the page is reloaded */
  }
}

function clearStoredActiveSchema(): void {
  try {
    sessionStorage.removeItem(ACTIVE_SCHEMA_STORAGE_KEY)
  } catch {
    /* storage unavailable: nothing was kept */
  }
}

/** `core.schemaOverrides` of the app config; an app config without it has no per-DAG settings. */
function readSchemaOverrides(): SchemaOverrides {
  return (
    (appConfig.getCore() as { schemaOverrides?: SchemaOverrides }).schemaOverrides ?? {}
  )
}

export const useGeneralStore = defineStore('general', {
  state: () => ({
    schemaRepository: new SchemaRepository(),
    executionRepository: new ExecutionRepository(),
    instanceRepository: new InstanceRepository(),
    userRepository: new UserRepository(),
    licenceRepository: new LicenceRepository(),
    versionRepository: new VersionRepository(),
    roleRepository: new RoleRepository(),
    warningsRepository: new WarningsRepository(),
    frontendConfigRepository: new FrontendConfigRepository(),
    warnings: [] as Warning[],
    notifications: [] as {
      message: string
      type: 'success' | 'warning' | 'info' | 'error'
    }[],
    licences: [],
    user: {},
    logo: logo,
    fullLogo: fullLogo,
    /** DAG the session works on; empty means `config.schema`. */
    schema: '',
    /** DAG the deployment opens with (`config.schema` before any switch). */
    defaultSchema: config.schema,
    /**
     * DAGs of `config.schemas` the user may switch between. Empty unless the deployment lists
     * several DAGs.
     */
    availableSchemas: [] as string[],
    /** True when the deployment lists several DAGs and Cornflow grants the user none of them. */
    noSchemaAccess: false,
    schemaConfig: {} as SchemaConfig,
    /** `core` of `src/app/config.ts`; `parameters` holds the active DAG's settings (`applyAppConfigForSchema`). */
    appConfig: appConfig.getCore(),
    /**
     * `parameters` as `src/app/config.ts` declares them, the base every DAG's settings are built on.
     * Kept raw: it holds functions and classes, and nothing renders from it.
     */
    appParametersBase: markRaw(
      cloneConfigValue(appConfig.getCore().parameters),
    ) as Record<string, any>,
    /**
     * `configFields` of the active DAG's settings. `applySchemaConfigToAppConfig` merges them with
     * the schema's, so they are kept apart from `appConfig.parameters.configFields`.
     */
    appConfigFields: (appConfig.getCore().parameters.configFields ??
      []) as ExecutionConfigField[],
    /** Picked value per executions history filter; `null` is "All". Empty without filters. */
    executionFilterValues: {} as ExecutionFilterValues,
    /** Options of each executions history filter, from its frontend-automation table. */
    executionFilterOptions: {} as Record<string, TableOption[]>,
    appDashboardRoutes: appConfig.getDashboardRoutes(),
    appDashboardPages: appConfig.getDashboardPages(),
    appDashboardLayout: appConfig.getDashboardLayout(),
    appInstanceDashboardRoutes: appConfig.getInstanceDashboardRoutes(),
    appInstanceDashboardPages: appConfig.getInstanceDashboardPages(),
    appInstanceDashboardLayout: appConfig.getInstanceDashboardLayout(),
    lastExecutions: [] as Execution[],
    loadedExecutions: [] as LoadedExecution[],
    selectedExecution: null,
    autoLoadInterval: null,
    /** Guards against overlapping auto-load ticks when a poll is still in flight. */
    autoLoadTickInFlight: false,
    isDrawerPinned: false, // New state for drawer pin status
    uploadComponentKey: 0,
    cornflowVersion: '',
    configurations: null as ConfigurationData | null,
    rawConfigurations: null as ConfigurationData | null, // Store raw configurations with original multilingual data
    /** Section definitions from frontend-automation (available_automations.sections). When set, drawer shows these sections above the default Master data block. Sorted by order. */
    masterDataSections: null as AutomationSectionDef[] | null,
    /** Group definitions from frontend-automation (available_automations.groups). Used to sort groups within sections. Sorted by order. */
    masterDataGroups: null as AutomationGroupDef[] | null,
    /** True while initial data (schema, configurations, drawer tables) is loading after login. */
    initialDataLoading: false,
    /** True once initializeData has been called at least once (prevents duplicate fetches). */
    dataInitialized: false,
    /**
     * What the backend tells the interface about each DAG of the user (`fetchFrontendConfig`);
     * null without an answer.
     */
    frontendConfig: null as FrontendConfig | null,

    /** Historical KPIs execution state (persists across navigation). */
    historical: {
      execution: null,
      dateRange: { from: '', to: '' },
      bannerMode: 'idle',
      executionId: null,
      errorMessage: null,
      checksData: null,
      checksWarningKeys: null,
    } as HistoricalState,
  }),
  actions: {
    async initializeData() {
      if (this.dataInitialized) return
      this.dataInitialized = true
      this.initialDataLoading = true
      try {
        // Ensure the API client has the token loaded
        const apiClient = await import('@cornflow-ui/core/api/Api')
        apiClient.default.initializeToken?.()

        await this.fetchUser()
        await this.fetchCornflowVersion()
        await this.fetchFrontendConfig()
        await this.resolveActiveSchema()
        this.applyAppConfigForSchema()
        if (!this.noSchemaAccess) {
          await this.setSchema()
          await this.setConfigurations()
          await this.loadExecutionFilters()
        }
        await this.fetchLicences()
        await this.fetchWarnings()

        // Let premium modules run their post-login init (e.g. latest-plan
        // prefetch). The core does not know about any specific module.
        await runPremiumInitialDataHooks()
      } finally {
        this.initialDataLoading = false
      }
    },

    async fetchWarnings() {
      if (!this.appConfig.parameters.enableWarnings) return
      try {
        this.warnings = await this.warningsRepository.getWarnings()
      } catch {
        this.warnings = []
      }
    },

    async fetchUser() {
      try {
        const userId = session.getUserId()
        const [user, allAssignments] = await Promise.all([
          this.userRepository.getUserById(userId),
          this.roleRepository.getAllUserRoleAssignments().catch(() => [] as import('@cornflow-ui/core/repositories/RoleRepository').UserRoleAssignment[]),
        ])
        // Filter assignments that belong to the current user
        const myAssignments = allAssignments.filter(
          (a) => String(a.user_id) === String(userId),
        )
        user.roles = myAssignments.map((a) => ({ id: a.role_id, name: a.role }))
        this.user = user

        // Derive admin status and role names; persist both for route guards (available before store is ready).
        // A platform administrator is an administrator too, with platform-only actions on top.
        const isPlatformAdmin = myAssignments.some((a) => a.role === 'platform_admin')
        const isAdmin = isPlatformAdmin || myAssignments.some((a) => a.role === 'admin')
        sessionStorage.setItem('isAdmin', isAdmin ? 'true' : 'false')
        sessionStorage.setItem('isPlatformAdmin', isPlatformAdmin ? 'true' : 'false')
        const roleNames = myAssignments.map((a: import('@cornflow-ui/core/repositories/RoleRepository').UserRoleAssignment) => a.role)
        sessionStorage.setItem('userRoles', JSON.stringify(roleNames))
      } catch (error) {
        console.error('Error getting user', error)
      }
    },

    async fetchCornflowVersion() {
      try {
        const version = await this.versionRepository.getCornflowVersion()
        this.cornflowVersion = version
      } catch (error) {
        console.error('Error getting cornflow version', error)
      }
    },

    /**
     * Asks the external backend what it tells the interface about each DAG of the user: the load
     * filters the DAG's ETL asks for and the endpoints its executions are read from. Asked once
     * after the login, and only when the app has an external backend (`hasExternalApp`); one
     * answer covers every DAG, so a DAG switch reads it again without asking. Without an answer
     * (no external backend, no endpoint, an error) no DAG asks load filters and every execution is
     * read from Cornflow.
     */
    async fetchFrontendConfig() {
      this.frontendConfig = null
      if (!config.hasExternalApp) return
      try {
        this.frontendConfig = await this.frontendConfigRepository.getFrontendConfig()
      } catch (error) {
        console.warn(
          'No frontend config from the backend: no DAG asks load filters and the executions are read from Cornflow',
          error,
        )
      }
    },

    /**
     * Options of a selector fed by a frontend-automation table. `joinFrom` is
     * `<table>.<column>` (e.g. 'plants.name'): each row of the table's list is one option, with
     * the row's `id` as the value and the column as the text. Empty, with a warning, when the
     * application has no such frontend-automation table (or no frontend automation at all).
     * With several DAGs the list carries the active DAG (see `TableRepository.getList`).
     */
    async fetchTableOptions(joinFrom: string): Promise<TableOption[]> {
      const source = parseJoinFrom(joinFrom)
      const tableConfig = source
        ? this.configurations?.masterData?.[source.table]
        : null
      if (!source || !tableConfig?.get_list) {
        console.warn(
          `No frontend-automation table for "${joinFrom}": its options come from one`,
        )
        return []
      }
      try {
        const repository = new TableRepository(tableConfig, i18n.global.t)
        const rows = normalizeGetListResponseToRows(
          await repository.getList(),
          tableConfig,
        )
        return rows
          .filter((row) => row?.id != null)
          .map((row) => ({
            value: row.id,
            title: String(row[source.field] ?? row.id),
          }))
      } catch (error) {
        console.error(`Error getting the options of ${joinFrom}`, error)
        return []
      }
    },

    /**
     * Loads the options of the executions history filters of the active DAG, after the login and
     * on a DAG switch. A filter keeps its value while it is still offered, and goes back to "All"
     * otherwise. Without filters it empties them.
     */
    async loadExecutionFilters() {
      const filters = readExecutionFilters(this.appConfig.parameters)
      if (filters.length === 0) {
        this.executionFilterOptions = {}
        this.executionFilterValues = {}
        return
      }

      const schema = this.getSchemaName
      const loaded = await Promise.all(
        filters.map(async (filter) => ({
          key: filter.key,
          options: await this.fetchTableOptions(filter.joinFrom),
        })),
      )
      // A DAG switch while loading loads the filters of the new DAG.
      if (schema !== this.getSchemaName) return
      const options: Record<string, TableOption[]> = {}
      const values: ExecutionFilterValues = {}
      for (const { key, options: filterOptions } of loaded) {
        const previous = this.executionFilterValues[key]
        options[key] = filterOptions
        values[key] = filterOptions.some((option) => option.value === previous)
          ? previous
          : null
      }
      this.executionFilterOptions = options
      this.executionFilterValues = values
    },

    /**
     * Picks a value for an executions history filter (`null` is "All"). The history lists the
     * executions again when the values change. Returns false when nothing changes or the value is
     * not one of the filter's options.
     */
    setExecutionFilterValue(key: string, value: unknown): boolean {
      if (
        !readExecutionFilters(this.appConfig.parameters).some(
          (filter) => filter.key === key,
        )
      ) {
        return false
      }
      const picked = hasFilterValue(value) ? value : null
      if (picked === (this.executionFilterValues[key] ?? null)) return false
      if (
        picked !== null &&
        !(this.executionFilterOptions[key] ?? []).some(
          (option) => option.value === picked,
        )
      ) {
        return false
      }
      this.executionFilterValues = { ...this.executionFilterValues, [key]: picked }
      return true
    },

    /**
     * Decides the DAG the session starts on. Only when the deployment lists several DAGs
     * (`schema` with several names, see `config.schemas`): asks Cornflow which ones the user may
     * use (`GET /schema/`) and enters the one kept from earlier in the session, else
     * `config.schema`, else the first granted.
     * With a single DAG it does nothing and makes no request.
     */
    async resolveActiveSchema() {
      this.noSchemaAccess = false
      if (!this.isMultiSchemaDeployment) {
        this.availableSchemas = []
        return
      }

      let granted: string[]
      try {
        granted = await this.schemaRepository.getAvailableSchemaNames()
      } catch (error) {
        // Without an answer from Cornflow the session stays on the default DAG, with no switcher;
        // the backend still decides what the user may do there.
        console.error('Error getting the schemas of the user', error)
        this.availableSchemas = this.defaultSchema ? [this.defaultSchema] : []
        this.applyActiveSchema(this.defaultSchema)
        return
      }

      if (this.user && typeof this.user === 'object') {
        ;(this.user as { schemas?: string[] }).schemas = granted
      }
      this.availableSchemas = (config.schemas ?? []).filter((schema) =>
        granted.includes(schema),
      )
      if (this.availableSchemas.length === 0) {
        this.noSchemaAccess = true
        return
      }

      const initial =
        [readStoredActiveSchema(), this.defaultSchema].find(
          (schema) => schema && this.availableSchemas.includes(schema),
        ) ?? this.availableSchemas[0]
      this.applyActiveSchema(initial)
    },

    /**
     * Points the session at `schema`. `config.schema` follows it because premium modules read it
     * (e.g. the ETL `?schema=` parameter).
     */
    applyActiveSchema(schema: string) {
      this.schema = schema
      config.schema = schema
      if (schema) storeActiveSchema(schema)
    },

    /**
     * Switches the session to another DAG without reloading the page: closes the loaded
     * executions, reloads the schema, its instance/solution tables and the views, and lets premium
     * modules reset what they keep per DAG. Navigation is up to the caller (see `useSchemaSwitch`).
     * Returns false when `schema` is not one the user may switch to.
     */
    async setActiveSchema(schema: string): Promise<boolean> {
      if (schema === this.getSchemaName || !this.availableSchemas.includes(schema)) {
        return false
      }

      this.closeExecutionSession()
      this.applyActiveSchema(schema)
      this.schemaConfig = {} as SchemaConfig
      this.applyAppConfigForSchema()
      await this.setSchema()
      const { inputData, resultsData } = this.schemaTables()
      this.rawConfigurations = {
        masterData: this.rawConfigurations?.masterData ?? ({} as TableSchema),
        inputData,
        resultsData,
      }
      this.updateLocalizedConfigurations()
      await this.loadExecutionFilters()
      this.incrementUploadComponentKey()
      await runPremiumActiveSchemaChangedHooks(schema)
      return true
    },

    /** Closes the loaded executions, the selection, the pollers and the historical KPIs. */
    closeExecutionSession() {
      this.stopAutoLoadExecutions()
      this.resetLoadedExecutions()
      this.setSelectedExecution(null)
      this.lastExecutions = []
      this.clearHistoricalExecution()
    },

    /**
     * Sets `appConfig.parameters` and the dashboard layouts to the active DAG's settings: the app's
     * `parameters` with the DAG's `core.schemaOverrides` entry on top. Built from the app's every
     * time, so nothing of the DAG loaded before carries over; the schema's solver settings are
     * applied on top afterwards (`setSchema`). `parameters` keeps its identity, so whoever holds it
     * reads the new values.
     */
    applyAppConfigForSchema() {
      const schema = this.getSchemaName
      const override = readSchemaOverrides()[schema]
      const resolved = resolveSchemaParameters(
        this.appParametersBase,
        schema,
        override?.parameters,
      )
      Object.assign(this.appConfig.parameters, resolved)
      this.appConfigFields = (resolved.configFields ?? []) as ExecutionConfigField[]
      this.appDashboardLayout =
        override?.dashboardLayout ?? appConfig.getDashboardLayout()
      this.appInstanceDashboardLayout =
        override?.instanceDashboardLayout ?? appConfig.getInstanceDashboardLayout()
    },

    /**
     * Empties everything that belongs to the logged-in user, so the next login in the same tab
     * loads its own user, roles, DAG and configurations. Called from the sign-in page, where every
     * way out of a session (logout, expired token, 401) ends.
     */
    resetSessionState() {
      this.closeExecutionSession()
      this.user = {}
      this.licences = []
      this.warnings = []
      this.schema = ''
      config.schema = this.defaultSchema
      this.schemaConfig = {} as SchemaConfig
      this.applyAppConfigForSchema()
      this.configurations = null
      this.rawConfigurations = null
      this.masterDataSections = null
      this.masterDataGroups = null
      this.executionFilterOptions = {}
      this.executionFilterValues = {}
      this.availableSchemas = []
      this.noSchemaAccess = false
      this.frontendConfig = null
      this.initialDataLoading = false
      this.dataInitialized = false
      clearStoredActiveSchema()
    },

    async fetchLicences() {
      try {
        this.licences = await this.licenceRepository.getLicences()
      } catch (error) {
        console.error('Error getting licences', error)
      }
    },

    async changeUserPassword(
      userId: string,
      password: string,
      currentPassword: string,
    ): Promise<{ success: boolean; message?: string }> {
      try {
        const result = await this.userRepository.changePassword(userId, password, currentPassword)
        if (result.success) sessionStorage.removeItem('pwdChangeRequired')
        return result
      } catch (error) {
        console.error('Error changing password', error)
        return { success: false }
      }
    },

    async resetUserMfa(userId: string): Promise<boolean> {
      try {
        return await this.userRepository.resetMfa(userId)
      } catch (error) {
        console.error('Error resetting the two-factor authentication', error)
        return false
      }
    },

    async setSchema() {
      try {
        const schema = await this.schemaRepository.getSchema(this.getSchemaName)
        this.schemaConfig = schema
        this.applySchemaConfigToAppConfig()
      } catch (error) {
        console.error('Error getting schema', error)
      }
    },

    /**
     * Updates app config parameters (solverConfig, executionSolvers, configFields) from the
     * schema's config when available, so the UI uses the backend schema as source of truth.
     * The app's config fields with a `source` or a `default` are kept on top of the schema's
     * (see `mergeAppConfigFields`).
     */
    applySchemaConfigToAppConfig() {
      const derived = getExecutionConfigFromSchemaConfig(
        this.schemaConfig?.config,
      )
      if (!derived) return

      this.appConfig.parameters.solverConfig = {
        ...this.appConfig.parameters.solverConfig,
        defaultSolver: derived.solverConfig.defaultSolver,
      }
      this.appConfig.parameters.executionSolvers = derived.executionSolvers
      this.appConfig.parameters.configFields = mergeAppConfigFields(
        derived.configFields,
        this.appConfigFields,
      )
    },

    async setConfigurations() {
      try {
        // Get master data, sections and groups from the frontend-automation
        // premium module (via the extension registry). Without it, the core runs
        // with no master-data (non-premium behaviour).
        let masterData: TableSchema = {}
        let masterDataSections: AutomationSectionDef[] | null = null
        let masterDataGroups: AutomationGroupDef[] | null = null
        try {
          const result = await loadPremiumMasterDataConfig()
          if (result) {
            masterData = result.config ?? {}
            masterDataSections =
              result.sections && result.sections.length > 0
                ? result.sections
                : null
            masterDataGroups =
              result.groups && result.groups.length > 0 ? result.groups : null
          }
        } catch (error) {
          console.warn('Frontend automation not available:', error)
          masterData = {}
        }

        // Instance and solution tables of the schema `setSchema` loaded (empty without one)
        const { inputData, resultsData } = this.schemaTables()

        // Store raw configurations with original multilingual data and section definitions
        this.rawConfigurations = {
          masterData: masterData || {},
          inputData: inputData || {},
          resultsData: resultsData || {},
        }
        this.masterDataSections = masterDataSections
        this.masterDataGroups = masterDataGroups

        // Create localized configurations
        this.updateLocalizedConfigurations()
      } catch (error) {
        console.error('Error getting configurations', error)
        // Initialize with empty configurations if everything fails
        this.rawConfigurations = {
          masterData: {} as TableSchema,
          inputData: {} as TableSchema,
          resultsData: {} as TableSchema,
        }
        this.masterDataSections = null
        this.masterDataGroups = null
        this.updateLocalizedConfigurations()
      }
    },

    /** Instance and solution tables of the loaded schema; each is empty when the schema has none. */
    schemaTables(): { inputData: TableSchema; resultsData: TableSchema } {
      const schema = this.schemaConfig
      return {
        inputData: transformJsonSchemaToAutomationFormat(
          schema?.instanceSchema,
          schema?.instanceChecksSchema,
          'instance',
        ),
        resultsData: transformJsonSchemaToAutomationFormat(
          schema?.solutionSchema,
          schema?.solutionChecksSchema,
          'solution',
        ),
      }
    },

    // Update configurations with current locale and apply user schema filtering
    updateLocalizedConfigurations() {
      if (!this.rawConfigurations) return

      const currentLocale = locale.value

      // Get user schemas for filtering (undefined means full access)
      const userSchemas =
        this.user && 'schemas' in this.user
          ? this.user.schemas
          : undefined

      // Helper function to resolve default groups
      const resolveConfigWithDefaultGroups = (config: TableSchema) => {
        const resolved = resolveTableConfigTitles(config, currentLocale)

        // Resolve default groups for tables that have group keys
        Object.keys(resolved).forEach((tableKey) => {
          const table = resolved[tableKey]
          if (
            table.group === 'input-tables' ||
            table.group === 'output-tables'
          ) {
            // For now, we'll use the original multilingual data if available
            if (
              table._originalGroup &&
              typeof table._originalGroup === 'object'
            ) {
              table.group =
                table._originalGroup[currentLocale] ||
                table._originalGroup.en ||
                table.group
            }
          }
        })

        return resolved
      }

      // Resolve localized titles first
      const localizedMasterData = resolveTableConfigTitles(
        this.rawConfigurations.masterData,
        currentLocale,
      )
      const localizedInputData = resolveConfigWithDefaultGroups(
        this.rawConfigurations.inputData,
      )
      const localizedResultsData = resolveConfigWithDefaultGroups(
        this.rawConfigurations.resultsData,
      )

      // Apply current-schema and user-schema filtering to masterData (frontend-automation tables).
      // Then apply user permission filter (user's allowed schemas).
      const currentSchema = this.getSchemaName
      const masterDataForSchema = filterTablesByCurrentSchema(
        localizedMasterData,
        currentSchema,
      )
      this.configurations = {
        masterData: filterTablesByUserSchemas(masterDataForSchema, userSchemas),
        inputData: localizedInputData,
        resultsData: localizedResultsData,
      }
    },

    async fetchExecutionsByDateRange(fromDate: Date, toDate: Date) {
      try {
        let executions = []
        if (!fromDate || !toDate) {
          executions = await this.executionRepository.getExecutions(
            this.getSchemaName,
            null,
            null,
            this.getExecutionFilterParams,
          )
        } else {
          executions = await this.executionRepository.getExecutions(
            this.getSchemaName,
            toUTCDayBoundary(fromDate),
            toUTCDayBoundary(toDate, true),
            this.getExecutionFilterParams,
          )
        }

        return executions
      } catch (error) {
        console.error('Error getting executions by date range', error)
      }
    },

    /**
     * The DAG's latest executions, newest first, whatever the history filters say (the side
     * menu offers them to load). The backend caps the list when no dates are given.
     */
    async fetchRecentExecutions(): Promise<Execution[]> {
      try {
        const executions = await this.executionRepository.getExecutions(
          this.getSchemaName,
          null,
          null,
        )
        return [...executions].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      } catch (error) {
        console.error('Error getting the latest executions', error)
        return []
      }
    },

    async fetchLoadedExecution(id: string) {
      try {
        const loadedExecution = await this.executionRepository.loadExecution(id)
        if (loadedExecution) {
          this.addLoadedExecution(loadedExecution)
          return true
        }
        return false
      } catch (error) {
        console.error('Error getting loaded execution', error)
      }
    },

    async createInstance(data) {
      try {
        const response = await this.instanceRepository.createInstance(data)
        return response
      } catch (error) {
        console.error('Error creating instance', error)
        return false
      }
    },

    /** Deletes an instance; false when it could not be deleted (the error is logged). */
    async deleteInstance(id: string) {
      try {
        return await this.instanceRepository.deleteInstance(id)
      } catch (error) {
        console.error('Error deleting instance', error)
        return false
      }
    },

    async getInstanceById(id: string) {
      try {
        const instance = await this.instanceRepository.getInstance(id)
        return instance
      } catch (error) {
        console.error('Error getting instance', error)
      }
    },

    async getInstanceDataChecksById(
      id: string,
      schema: string,
      config?: Record<string, any>,
    ) {
      try {
        const dataChecks =
          await this.instanceRepository.launchInstanceDataChecks(
            id,
            schema,
            config,
          )
        const executionId = dataChecks.id

        let execution
        do {
          execution = await this.executionRepository.loadExecution(executionId)
          if (execution && isExecutionActive(execution.state)) {
            await new Promise((resolve) => setTimeout(resolve, 3000))
          }
        } while (execution && isExecutionActive(execution.state))

        // The checks ran unless the execution ended in a failure
        if (
          execution &&
          (execution.state === ExecutionState.Solved ||
            execution.state === ExecutionState.SolutionLoaded ||
            execution.state === ExecutionState.NotRun)
        ) {
          const instance = await this.instanceRepository.getInstance(id)
          return instance
        } else {
          // Execution failed - return null to indicate failure
          console.warn(
            `Data checks failed with execution state: ${execution?.state}`,
          )
          return null
        }
      } catch (error) {
        console.error('Error getting instance data checks', error)
        return null // Explicitly return null to indicate an error
      }
    },

    /**
     * Run the full historical KPI flow: create execution -> data-check-kpis -> poll until done.
     * The resulting execution is stored in `historical.execution` and never added to
     * loadedExecutions or set as selectedExecution/latestPlan.
     */
    async runHistoricalKpiFlow(startDate: string, endDate: string) {
      clearHistoricalPollTimer()
      this.historical = {
        execution: null,
        dateRange: { from: startDate, to: endDate },
        bannerMode: 'creating',
        executionId: null,
        errorMessage: null,
        checksData: null,
        checksWarningKeys: null,
      }

      try {
        const execId =
          await this.executionRepository.createHistoricalKpisExecution(
            startDate,
            endDate,
          )
        this.historical.executionId = execId

        this.historical.bannerMode = 'data_check'
        try {
          const schema =
            await this.executionRepository.getExecutionSchema(execId)
          await this.executionRepository.startDataCheckKpisForExecution(
            execId,
            schema,
          )
        } catch (err: any) {
          this.historical.errorMessage =
            err?.message || 'Error starting data-check KPIs'
          this.historical.bannerMode = 'error'
          return
        }

        const poll = async () => {
          clearHistoricalPollTimer()
          this.historical.bannerMode = 'polling'
          try {
            const loaded = await this.executionRepository.loadExecution(execId)
            const state = loaded.state

            if (isExecutionActive(state)) {
              historicalPollTimer = setTimeout(() => {
                void poll()
              }, HISTORICAL_POLL_MS)
              return
            }

            if (state < 0) {
              ;(this.historical as any).errorMessage = (i18n.global as any).t(
                'historical.statusCalculationError',
              )
              this.historical.bannerMode = 'error'
              return
            }

            const solution = loaded.experiment?.solution
            const instance = loaded.experiment?.instance
            const kpisEmpty =
              !solution?.rawKpis ||
              Object.keys(solution.rawKpis).length === 0 ||
              Object.values(solution.rawKpis).every((v) => v == null)
            const solutionChecksPresent = hasAnyChecksData(solution?.dataChecks)
            const instanceChecksPresent = hasAnyChecksData(instance?.dataChecks)

            if (solutionChecksPresent || instanceChecksPresent) {
              const warningKeys = [
                ...extractWarningKeysFromSchema(
                  this.schemaConfig?.instanceChecksSchema,
                ),
                ...extractWarningKeysFromSchema(
                this.schemaConfig?.solutionChecksSchema,
                ),
              ]
              this.historical.checksData = {
                ...buildNonEmptyChecksMap(instance?.dataChecks),
                ...buildNonEmptyChecksMap(solution?.dataChecks),
              }
              this.historical.checksWarningKeys =
                warningKeys.length > 0 ? warningKeys : null

              if (kpisEmpty) {
                this.historical.errorMessage = instanceChecksPresent
                  ? 'Instance checks found errors. KPIs could not be calculated.'
                  : 'Solution checks found errors. KPIs could not be calculated.'
                this.historical.bannerMode = 'checks_error'
                return
              }

              // KPIs are present but there are checks — treat as warnings
              this.historical.execution = markRaw(loaded)
              this.historical.bannerMode = 'checks_warning'
              return
            }

            this.historical.execution = loaded
            this.historical.bannerMode = 'done'
          } catch (err: any) {
            this.historical.errorMessage = err?.message || String(err)
            this.historical.bannerMode = 'error'
          }
        }

        void poll()
      } catch (err: any) {
        this.historical.errorMessage =
          err?.message || 'Error creating historical execution'
        this.historical.bannerMode = 'error'
      }
    },

    clearHistoricalExecution() {
      clearHistoricalPollTimer()
      this.historical = {
        execution: null,
        dateRange: { from: '', to: '' },
        bannerMode: 'idle',
        executionId: null,
        errorMessage: null,
        checksData: null,
        checksWarningKeys: null,
      }
    },

    /** Creates (and, unless `params` says `?run=0`, launches) an execution; throws the backend's error. */
    async createExecution(execution: Execution, params: string = '') {
      return this.executionRepository.createExecution(execution, params)
    },

    async uploadSolutionData(executionId: string, solutionData: any) {
      try {
        await this.executionRepository.uploadSolutionData(
          executionId,
          solutionData,
        )
        return true
      } catch (error) {
        console.error('Error uploading solution data:', error)
        return false
      }
    },

    async deleteExecution(id: string) {
      try {
        const result = await this.executionRepository.deleteExecution(id)
        if (result) {
          // Filter out the execution with the given id from lastExecutions
          this.lastExecutions = this.lastExecutions.filter(
            (execution) => execution.id !== id,
          )

          // Filter out the execution with the given executionId from loadedExecutions
          this.loadedExecutions = this.loadedExecutions.filter(
            (execution) => execution.executionId !== id,
          )
        }
        return result
      } catch (error) {
        console.error('Error deleting execution', error)
      }
    },

    addLoadedExecution(loadedExecution: LoadedExecution) {
      // `markRaw` opts the execution (and its huge instance/solution.data
      // trees) out of Pinia's deep reactive Proxy. Without this, every cell
      // read in the input/output tables went through a Proxy trap, which is
      // multi-ms per access at 500k rows. Row-level edits flow through
      // `useTableChanges` (a separate reactive map), so we don't need
      // cell-level reactivity here. The store still reacts to push/splice
      // and to `selectedExecution` reassignment, which is what the UI
      // actually consumes.
      const rawExecution = markRaw(loadedExecution)
      const index = this.loadedExecutions.findIndex(
        (execution) => execution.executionId === rawExecution.executionId,
      )

      if (index === -1) {
        this.loadedExecutions.push(rawExecution)
      } else {
        this.loadedExecutions.splice(index, 1, rawExecution)
      }

      // Start auto-loading executions
      this.autoLoadExecutions()
    },

    async autoLoadExecutions() {
      // Clear any existing interval
      this.stopAutoLoadExecutions()

      // Start a new interval. We poll only execution **state** (a few bytes)
      // via the lightweight `getExecutionState` endpoint, and only re-fetch
      // the full instance+solution payload when state actually transitions
      // out of the running set ({0, -7}). Previously every tick re-pulled
      // the full `/data/` + instance for each still-running execution,
      // which for 500k-row instances meant several MB downloaded every 4s.
      this.autoLoadInterval = setInterval(async () => {
        // Prevent overlapping ticks. The callback is async, so if the previous
        // tick is still awaiting slow or failing requests (e.g. a CORS/network
        // failure that takes a while to reject), setInterval would fire another
        // tick anyway and they would stack up into a flood of parallel calls.
        // Skip while one is already running.
        if (this.autoLoadTickInFlight) return
        this.autoLoadTickInFlight = true
        try {
          for (const execution of this.loadedExecutions) {
            if (!isExecutionActive(execution.state)) continue
            // A hard failure of the poll itself (backend down/unavailable)
            // stops the loop instead of hammering a failing endpoint every 4s.
            const keepPolling = await this.refreshRunningExecution(execution)
            if (!keepPolling) return
          }
        } finally {
          this.autoLoadTickInFlight = false
        }
      }, 4000) // Check every 4 seconds
      autoLoadPollTimer = this.autoLoadInterval
    },

    /**
     * Polls a single running execution's lightweight state and, only when it
     * transitions out of the running set, re-fetches and stores the full
     * payload. Extracted from `autoLoadExecutions` to keep nesting/complexity
     * low. Returns `true` to keep polling, or `false` on a hard failure of the
     * poll itself (backend down/unavailable) so the caller stops the interval.
     */
    async refreshRunningExecution(
      execution: LoadedExecution,
    ): Promise<boolean> {
      try {
        const meta = await this.executionRepository.getExecutionState(
          execution.executionId,
        )
        if (!meta) return true
        // Still queued or running → keep polling; from queued to running only the state changes.
        if (isExecutionActive(meta.state)) {
          if (meta.state !== execution.state) {
            this.setLoadedExecutionState(execution.executionId, meta.state)
          }
          return true
        }

        // State transitioned: now (and only now) fetch the full payload, for the
        // value picked when the backend gives it in parts.
        const updatedExecution = await this.executionRepository.loadExecution(
          execution.executionId,
          execution.getDataFilterSelection?.() ?? null,
        )
        if (!updatedExecution) return true

        this.addLoadedExecution(updatedExecution)

        if (
          this.selectedExecution &&
          this.selectedExecution.executionId === execution.executionId
        ) {
          this.selectedExecution = updatedExecution
        }
        return true
      } catch (error) {
        // A hard failure of the poll itself (timeout, 502/503, network, invalid
        // token) means the backend is down/unavailable — stop polling instead
        // of hammering it (which also feeds the invalid-token cascade after a
        // restart) and let the user know. (401 is already handled by the API
        // client, which clears the session and redirects, so we skip it here.)
        console.error('Error auto-loading execution', error)
        this.stopAutoLoadExecutions()
        const message = error instanceof Error ? error.message : String(error)
        if (!message.includes('Unauthorized')) {
          showSnackbar(
            i18n.global.t('projectExecution.snackbar.autoLoadError'),
            'error',
          )
        }
        return false
      }
    },

    /**
     * Puts a loaded execution in `state` without reading its data again. The execution is
     * replaced, not changed in place: the store keeps executions raw, so only a new object is seen.
     */
    setLoadedExecutionState(executionId: string, state: number) {
      const index = this.loadedExecutions.findIndex(
        (execution) => execution.executionId === executionId,
      )
      if (index === -1) return
      const updated = markRaw(this.loadedExecutions[index].withState(state))
      this.loadedExecutions.splice(index, 1, updated)
      if (this.selectedExecution?.executionId === executionId) {
        this.selectedExecution = updated
      }
    },

    /** Stops the background execution-state polling interval, if running. */
    stopAutoLoadExecutions() {
      this.autoLoadTickInFlight = false
      if (this.autoLoadInterval) {
        clearInterval(this.autoLoadInterval)
        this.autoLoadInterval = null
      }
      autoLoadPollTimer = null
    },

    removeLoadedExecution(index: number) {
      this.loadedExecutions.splice(index, 1)
    },

    resetLoadedExecutions() {
      this.loadedExecutions = []
    },

    setSelectedExecution(executionId: string | null) {
      if (executionId === null) {
        this.selectedExecution = null
      } else {
        this.selectedExecution = this.loadedExecutions.find(
          (execution) => execution.executionId === executionId,
        )
      }
    },

    /**
     * Reads a loaded execution that the backend gives in parts again, for `value`, an option of
     * its `dataFilter`. The tables, filters and dashboard picked on it are kept.
     *
     * @returns Whether it was read; when not, the execution stays as it was and a snackbar says so
     */
    async setExecutionDataFilterValue(
      executionId: string,
      value: string,
    ): Promise<boolean> {
      const current = this.loadedExecutions.find(
        (execution) => execution.executionId === executionId,
      )
      if (!current?.dataFilter) return false
      if (current.dataFilter.value === value) return true
      try {
        const reloaded = await this.executionRepository.loadExecution(
          executionId,
          { param: current.dataFilter.param, value },
        )
        reloaded.keepPreferencesOf(current)
        this.addLoadedExecution(reloaded)
        if (this.selectedExecution?.executionId === executionId) {
          this.selectedExecution = reloaded
        }
        return true
      } catch (error) {
        console.error('Error reading the execution for another value', error)
        showSnackbar(
          i18n.global.t('projectExecution.snackbar.dataFilterError'),
          'error',
        )
        return false
      }
    },

    addNotification(notification: {
      message: string
      type: 'success' | 'warning' | 'info' | 'error'
    }) {
      this.notifications.push(notification)
    },

    removeNotification(index: number) {
      this.notifications.splice(index, 1)
    },

    resetNotifications() {
      this.notifications = []
    },

    incrementUploadComponentKey() {
      this.uploadComponentKey++
    },

    async getDataToDownload(
      id: string,
      onlySolution: boolean = false,
      onlyInstance: boolean = false,
    ) {
      let solution = false
      let instance = false
      if (onlySolution) {
        solution = true
      }

      if (onlyInstance) {
        instance = true
      }

      // A loaded execution given in parts downloads the part on screen.
      const loaded = this.loadedExecutions.find(
        (execution) => execution.executionId === id,
      )
      await this.executionRepository.getDataToDownload(
        id,
        solution,
        instance,
        loaded?.getDataFilterSelection?.() ?? null,
      )
    },

    // Drawer pin actions
    setDrawerPinned(isPinned: boolean) {
      this.isDrawerPinned = isPinned
    },

    toggleDrawerPin() {
      this.isDrawerPinned = !this.isDrawerPinned
    },
  },
  getters: {
    getWarnings(): Warning[] {
      return this.warnings
    },

    getNotifications(): any {
      return this.notifications
    },

    getLogo(): string {
      return this.logo
    },

    getUser(): any {
      return this.user
    },

    /**
     * Gets the schemas (DAGs) the user has access to.
     * Returns undefined if user has access to all tables (no restrictions).
     */
    getUserSchemas(): string[] | undefined {
      if (this.user && 'schemas' in this.user) {
        return this.user.schemas
      }
      return undefined
    },

    /**
     * Checks if the current user has access to all frontend automation tables.
     * Returns true if user has no schema restrictions.
     */
    userHasFullAccess(): boolean {
      if (
        this.user &&
        'hasFullAccess' in this.user &&
        typeof this.user.hasFullAccess === 'function'
      ) {
        return this.user.hasFullAccess()
      }
      // Default to full access if user doesn't have the method
      return true
    },

    getLicences(): any {
      return this.licences
    },

    getSchemaName(): string {
      return this.schema || config.schema
    },

    /** True when the deployment lists several DAGs in `config.schemas`. */
    isMultiSchemaDeployment(): boolean {
      return (config.schemas?.length ?? 0) > 1
    },

    /** True when the user may switch between more than one DAG. */
    canSwitchSchema(): boolean {
      return this.availableSchemas.length > 1
    },

    /** Filters of the executions history the app declares (`executionFilters`). Empty when none. */
    getExecutionFilters(): ExecutionFilter[] {
      return readExecutionFilters(this.appConfig.parameters)
    },

    /** Picked executions history filters as query parameters, without the ones set to "All". */
    getExecutionFilterParams(): Record<string, string> {
      return toFilterQueryParams(this.executionFilterValues)
    },

    getSchemaConfig(): SchemaConfig {
      return this.schemaConfig
    },

    /** The load filters the ETL of the active DAG asks for (`fetchFrontendConfig`). */
    getLoadFilterFields(): ExecutionConfigField[] {
      return loadFilterFieldsOfDag(this.frontendConfig, this.getSchemaName)
    },

    getExecutionSolvers(): string[] {
      return (
        this.schemaConfig.config?.properties.solver?.enum ||
        this.appConfig.parameters.executionSolvers
      )
    },

    /** A tab per loaded execution: its id, name, state and the state of its solution. */
    getLoadedExecutionTabs(): ExecutionTab[] {
      return this.loadedExecutions.map((execution) => ({
        value: execution.executionId,
        text: execution.name,
        state: execution.state,
        solutionStatusCode: execution.solutionState?.status_code ?? null,
      }))
    },

    getConfigurations(): ConfigurationData | null {
      return this.configurations
    },

    historicalState: (state): HistoricalState => {
      return state.historical as unknown as HistoricalState
    },

    /**
     * Returns true if the currently logged-in user is an admin.
     * Reads from sessionStorage (set during login).
     */
    isAdmin(): boolean {
      return sessionStorage.getItem('isAdmin') === 'true'
    },

    /** Whether the signed-in user is a platform administrator (set when the user is fetched). */
    isPlatformAdmin(): boolean {
      return sessionStorage.getItem('isPlatformAdmin') === 'true'
    },
  },
})

// During development, Vite hot-reloads this module on every edit but does not
// stop timers started by the previous instance. Clear all background pollers on
// dispose so they don't pile up into zombie intervals hammering the backend.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    clearHistoricalPollTimer()
    if (autoLoadPollTimer) {
      clearInterval(autoLoadPollTimer)
      autoLoadPollTimer = null
    }
  })
  import.meta.hot.accept(acceptHMRUpdate(useGeneralStore, import.meta.hot))
}
