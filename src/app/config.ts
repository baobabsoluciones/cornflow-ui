import { Instance } from '@/app/models/Instance.ts'
import { Solution } from '@/app/models/Solution.ts'
import { Experiment } from '@/app/models/Experiment.ts'
import type { RouteRecordRaw } from 'vue-router'
import type {
  ExecutionFilter,
  ExecutionsListEndpoint,
} from '@cornflow-ui/core/types/executionFilters'
import type { SchemaOverrides } from '@cornflow-ui/core/utils/schemaOverrides'
import type { ProposeExecutionName } from '@cornflow-ui/core/composables/create-execution/executionName'
import type { ExecutionSummaryResolver } from '@cornflow-ui/core/types/executionSummary'
import type { TablePresentationOverride } from '@cornflow-ui/core/utils/tablePresentation'

/**
 * Definition for an app-specific section (top-level or subsection).
 * Used to build routes and drawer menu dynamically.
 */
export interface AppSectionDef {
  /**
   * URL segment for a leaf or a section that has its own view.
   * Omit for a drawer-only group header (parent with `subPages` only).
   */
  path?: string
  name: string
  titleKey: string
  icon: string
  component?: () => Promise<unknown>
  subPages?: AppSectionDef[]
  /**
   * When true, the drawer hides this entry until an execution is selected
   * (same behaviour as Input data / Results).
   */
  requiresSelectedExecution?: boolean
  /**
   * When true, shows a loading overlay on route enter until the view calls
   * `setPageReady()` from `useAppSectionPageReady()`.
   */
  showsLoadingOnEnter?: boolean
  /** Shown (drawer and route) only to users with at least one of these role names. */
  roles?: string[]
  /** Shown (drawer and route) only while the session works on one of these DAGs. */
  schemas?: string[]
}

/**
 * Menu item for the drawer (resolved from AppSectionDef).
 */
export interface AppSectionMenuItem {
  titleKey: string
  icon: string
  /** Omitted when the section is a non-navigable group header (only subPages). */
  to?: string
  subPages?: {
    titleKey: string
    icon: string
    to: string
    requiresSelectedExecution?: boolean
    roles?: string[]
    schemas?: string[]
  }[]
  requiresSelectedExecution?: boolean
  roles?: string[]
  schemas?: string[]
}

/**
 * A file entry shown in the Help Center download list.
 * Configure via `helpMenuFiles` in `createAppConfig`.
 */
export interface HelpMenuDownloadableFile {
  /** i18n key for the label shown next to the download icon. */
  labelKey: string
  /**
   * Path relative to the public directory. Use `{lang}` as a placeholder
   * if the file varies by locale (e.g. `'manual/user_manual_{lang}.pdf'`).
   */
  publicPath: string
  /** `download` attribute value. Defaults to the filename from `publicPath`. */
  downloadName?: string
}

/**
 * Sub-section definition for a frontend-automation section.
 * Allows adding custom views (e.g. dashboards) inside a section that comes from the schema.
 */
export interface FrontendAutomationSubsectionDef {
  /** URL path segment (e.g. 'dashboard'). Full path will be /configuration/section/{sectionId}/{path}. */
  path: string
  name: string
  titleKey: string
  icon: string
  component: () => Promise<unknown>
  /** Shown (drawer and view) only to users with at least one of these role names. */
  roles?: string[]
  /** Shown (drawer and view) only while the session works on one of these DAGs. */
  schemas?: string[]
  /** Listed before the section's tables in the drawer; otherwise after them. */
  beforeTables?: boolean
}

function normalizeAppSectionPath(path: string | undefined): string | undefined {
  if (path === undefined || path === '') return undefined
  return path.startsWith('/') ? path : `/${path}`
}

function mapAppSectionDefToMenuItem(section: AppSectionDef): AppSectionMenuItem {
  return {
    titleKey: section.titleKey,
    icon: section.icon,
    to: normalizeAppSectionPath(section.path),
    requiresSelectedExecution: section.requiresSelectedExecution === true,
    roles: section.roles,
    schemas: section.schemas,
    subPages: section.subPages?.map((sub) => ({
      titleKey: sub.titleKey,
      icon: sub.icon,
      to: normalizeAppSectionPath(sub.path)!,
      requiresSelectedExecution: sub.requiresSelectedExecution === true,
      roles: sub.roles,
      schemas: sub.schemas,
    })),
  }
}

/** Route meta derived from an app section definition. */
export interface AppSectionRouteMeta {
  showsLoadingOnEnter?: boolean
  roles?: string[]
  schemas?: string[]
}

function mapAppSectionDefToRouteMeta(
  section: AppSectionDef,
): AppSectionRouteMeta {
  return {
    showsLoadingOnEnter: section.showsLoadingOnEnter === true,
    ...(section.roles ? { roles: section.roles } : {}),
    ...(section.schemas ? { schemas: section.schemas } : {}),
  }
}

function mapAppSectionDefToRoute(section: AppSectionDef): RouteRecordRaw | null {
  if (!section.path || !section.component) return null

  return {
    path: section.path.replace(/^\//, ''),
    name: section.name,
    component: section.component,
    keepAlive: true,
    meta: mapAppSectionDefToRouteMeta(section),
  } as unknown as RouteRecordRaw
}

function collectAppSectionRoutePrefixes(
  sections: AppSectionDef[],
  predicate: (section: AppSectionDef) => boolean,
): string[] {
  const prefixes: string[] = []

  const collect = (items: AppSectionDef[]) => {
    for (const item of items) {
      if (predicate(item) && item.path) {
        const path = normalizeAppSectionPath(item.path)
        if (path) prefixes.push(path)
      }
      if (item.subPages?.length) collect(item.subPages)
    }
  }

  collect(sections)
  return prefixes
}

function collectInstanceDependentAppRoutePrefixes(
  sections: AppSectionDef[],
): string[] {
  return collectAppSectionRoutePrefixes(
    sections,
    (item) => item.requiresSelectedExecution === true,
  )
}

function collectLoadingOnEnterAppRoutePrefixes(
  sections: AppSectionDef[],
): string[] {
  return collectAppSectionRoutePrefixes(
    sections,
    (item) => item.showsLoadingOnEnter === true,
  )
}
/** Declarative rules for master vs uploaded row matching and display normalization (per table key). */
export type MasterTableMatchingDictionaryRule = {
  sourceTable: string
  keyField: string
  valueField: string
  targetFields: string[]
}

export type MasterTableCompareStrategy = {
  matchFields: string[]
  dictionaries?: Record<string, MasterTableMatchingDictionaryRule>
}

export type MasterTableMatchingConfig = {
  compareStrategies: Record<string, MasterTableCompareStrategy>
}

/** Layout of the sign-in page: the login background behind a card, or a brand panel beside the form. */
export type LoginLayout = 'photo' | 'brand'

/**
 * Application configuration factory.
 * See README.md section "Internal app configuration" for detailed documentation.
 */
const createAppConfig = () => ({
  core: {
    Experiment: Experiment,
    Instance: Instance,
    Solution: Solution,
    parameters: {
      valuesJsonPath: '/values.json',
      /**
       * ETL configuration. Only relevant when useEtlBackend is true.
       * - useEtlBackend: send files to backend ETL; response is used as instance data.
       * - sendInstanceFilesAsZip: zip all files before sending to the ETL endpoint.
       * - enableEtlMetadataAndReview: expect __metadata__ in the ETL response, show the
       *   review step with table/parameter switches, and call POST /etl/update/ on advance.
       * - sendSchema: include the schema name (from config.schema) as a query param (?schema=).
       * - enableLoadFromDb: show “Obtener todos los datos de base de datos” button alongside
       *   “Cargar archivos”. Clicking it calls POST /etl/ with no files (just schema if sendSchema).
       *   Continue is always blocked until the user loads data via either button.
       */
      etl: {
        useEtlBackend: false,
        sendInstanceFilesAsZip: false,
        enableEtlMetadataAndReview: false,
        sendSchema: false,
        enableLoadFromDb: false,
      },
      showTablesWithoutSchema: false,
      showOpenIdUsername: true,
      /**
       * Sign-in page. `layout`: 'photo' (the app's login background, the form on a card) or
       * 'brand' (a panel in the primary colour, with the company logo, the app name and
       * `description`, beside the form). `subtitle` goes under the title; without it the page
       * shows a generic one. Both are texts or i18n keys.
       */
      login: {
        layout: 'photo' as LoginLayout,
        subtitle: '',
        description: '',
      },
      /**
       * Optional columns of the project executions table. `showSolver` is the odd one out:
       * the solver column is shown unless it is explicitly set to false, so deployments with
       * a single solver can drop a column that carries no information.
       */
      showExtraProjectExecutionColumns: {
        showUserName: false,
        showEndCreationDate: true,
        showTimeLimit: false,
        showUserFullName: true,
        showSolver: true,
      },

      allowEditInstance: true,

      /**
       * When true, downloading an execution's solution/instance fetches a backend-generated
       * zip via `GET /execution/files/<execution_id>/` instead of building Excel files
       * locally from `experiment.downloadExcel(...)`.
       *
       * Backend response semantics (see README — Execution files download):
       * - HTTP 200 (zip): download the response body as a file.
       * - HTTP 400 with `{ status: 0 | -1, error }`: no backend file available. Fall back
       *   to the local Excel generation flow.
       * - HTTP 400 with `{ status: -2 | -3, error }`: files outdated/deleted. Trigger
       *   regeneration through the data-checks-kpis workflow, then retry.
       * - HTTP 404: execution not found / not accessible. Surface the error.
       * - HTTP 501: execution files deactivated for this deployment. Fall back to the
       *   local Excel generation flow.
       *
       * When false, the app keeps the current behavior (local Excel build in
       * `ExecutionRepository.getDataToDownload`).
       */
      useBackendExecutionFilesDownload: false,

      showDashboardMainView: false,

      /**
       * Filters of the executions history (e.g. the plant), next to its date filters. Each one
       * offers "All" and the rows of a frontend-automation table (`joinFrom: 'plants.name'`), and
       * sends the picked row's `id` to the executions list. With several DAGs the table is asked
       * for the rows of the active DAG (`?schema=`). Needs frontend automation. Empty means date
       * filters only. See README "Executions history filters".
       */
      executionFilters: [] as ExecutionFilter[],

      /**
       * Where the executions list is requested, e.g. `{ path: '/executions/', isExternal: true }`
       * for a backend that filters it by the executions history filters. `null` means Cornflow's
       * `GET /execution/`. The `get_list` the backend declares for a DAG in
       * `GET /external/frontend-config/` comes first. See README "Execution endpoints".
       */
      executionsListEndpoint: null as ExecutionsListEndpoint | null,

      /**
       * Text of each DAG in the module selector, by DAG name (literal text or i18n key). Only used
       * when `schema` (external config) lists several DAGs. A DAG without an entry shows its name.
       */
      schemaLabels: {} as Record<string, string>,

      /**
       * Default landing view after login: a route path without the leading slash, e.g.
       * 'history-execution', or 'configuration/section/{sectionId}/{path}' for a view inside a
       * frontend-automation section. Role gating reads its first segment.
       * If the user's role forbids this view, the role's own `defaultView` (from rolesConfig) is used,
       * or the first allowed view from the priority list as ultimate fallback.
       */
      defaultView: 'history-execution',

      /**
       * Page an execution opens on once it is loaded from the side menu or the history, or viewed
       * after launching it (route path segment of a page of the menu, e.g. 'plan-summary';
       * 'results' or 'input-data' for the first page of that group). `null` means the first page
       * of its results. An execution without a solution never opens on its results, and a user
       * already on a page of the loaded execution stays on it. See README "Default view of an
       * execution".
       */
      executionDefaultView: null as string | null,

      latestPlanConfig: {
        enableLatestPlan: false,
        showStarInTabBar: false,
        enableUpToDateTracking: false,
      },

      sectionTitles: {
        masterData: null as string | null,
        inputData: null as string | null,
        results: null as string | null,
      },

      /** When true, master-data changes show a global banner with a button to start replanning (not automatic). */
      enableRecalculationOnMasterEdit: true,

      enableHistoricalKpis: true,
      enableKpisResponseMerge: true,
      /**
       * Controls how KPI tables are shown in the Results section when the API returns a
       * separate `kpis` object alongside `data`.
       * - 'disabled': No special handling; everything merged into solution.data as-is.
       * - 'separate': Show solution tables, then the KPI tables group, then validations (when present).
       */
      kpiTablesDisplayMode: 'disabled' as 'disabled' | 'separate',

      /**
       * When true, admin users see the Roles Management section in the drawer and can access /roles-management.
       * Set to false to hide it even for admins.
       */
      enableRolesManagement: true,

      /**
       * When true, admins can create, rename, and delete role definitions in Roles Management (left panel).
       * When false, the role list is read-only; user–role assignment (right panel) is unchanged.
       */
      allowEditRoles: false,

      enableWarnings: false,

      /**
       * When true, users may switch to dark mode (or follow the system's) in their settings. Turn it
       * on once the app's own screens and dashboards read well on dark surfaces.
       */
      enableDarkMode: false,

      /**
       * When true, users who sign in with Cornflow can generate a personal access token in their
       * settings. The server decides whether tokens are allowed; this only hides the card.
       */
      enablePersonalTokens: true,

      enableSolutionRecalculation: false,

      enableMasterTableMatching: false,
      
      /**
       * When true, shows the "Replace master with uploaded data" option next to "Use database data"
       * for tables that support overwrite_all. When the backend returns offer_force_retry (e.g.
       * dependent items), a confirmation dialog allows the user to force overwrite (retry with force=true).
       */
      enableReplaceMasterWithUploaded: false,

        /**
       * When true, the master-data section shows the "Edit all master tables" dropdown action,
       * which opens a single modal to upload / overwrite / bulk-update every master table at once
       * via POST /edit-all-tables/. Independent from `enableReplaceMasterWithUploaded` (that one
       * only controls the per-table "Save to master" action in the instance review step).
       */
        enableEditAllMasterTables: false,

      /**
       * When true, the errors of the data checks (a check table marked with is_warning=false in
       * the schema that has rows) stop the launch of the execution.
       */
      enableBlockAdvanceOnCheckErrors: false,

      /**
       * How the new-execution screen is laid out: `'panel'`, one page with the launch panel on
       * the right, or `'steps'`, Data, Review and Launch as steps with a bar at the top.
       */
      newExecutionLayout: 'panel',

      /**
       * When true, the new-execution screen has a control in its header to change between the
       * two layouts on the spot. The choice is remembered in the browser.
       */
      enableNewExecutionLayoutSwitch: false,

      /**
       * Master table matching: optional per-table business keys (`matchFields`) and
       * dictionary-based display normalization before diff (see `applyMasterTableDisplayNormalization` in schemaUtils).
       */
      masterTableMatchingConfig: {
        compareStrategies: {},
      } satisfies MasterTableMatchingConfig,

      /**
       * Agent (core): disabled by default. `runtime` is an optional scaffold so each deployment
       * only fills paths/adapters. Add `mentions` only with a real `adapter` and/or non-empty
       * `sources` (each entry must supply `listPath`, `rowMapping`, `outgoingTemplate`, etc.).
       */
      agent: {
        enabled: false as boolean,
        runtime: {
          stream: {
            // isExternal: false, // true → GET/POST under {backend}/external/...
            // path: '/agent/', // defaults to `/agent/` in AgentRepository
          },
          // @-mentions: enable with `adapter` + `listPath`, or non-empty `sources[]`.
          // mentions: {
          //   defaultLimit: 200,
          //   listPath: '/your-list-endpoint/',
          //   adapter: createHttpListMentionsAdapter({
          //     idKeys: ['id'],
          //     labelKeys: ['name', 'label'],
          //     aliasKeyGroups: [['code', 'alias']],
          //   }),
          //   // outgoingTemplate: 'entity id {id}',
          //   // sources: [
          //   //   {
          //   //     key: 'list_a',
          //   //     listPath: '/other-list/',
          //   //     rowMapping: { idKeys: ['id'], labelKeys: ['name'] },
          //   //     outgoingTemplate: 'record_ref {id}',
          //   //   },
          //   // ],
          // },
          // ui: {
          //   showResponseTime: true,
          // },
        },
      },

      /**
       * The "create execution" screen. See docs/create-execution-flows.md.
       * - `component`: the app's own flow instead of core's page, as a lazy import, e.g.
       *   `() => import('@/app/views/MyCreateExecutionView.vue')`. A DAG sets a flow of its own in
       *   `schemaOverrides.<dag>.parameters.createExecution.component`, which takes precedence over
       *   this one; with neither, the DAG gets core's page.
       * - `proposeName`: the rule that names the execution when its data is loaded; by default the
       *   first file's name, or "Data of <date>", followed by the load filters.
       * - `tables`: the group and the view of a table of the data in the review, by table name,
       *   e.g. `{ demand: { group: 'Demand', view: { type: 'heatmap', rows: 'day', columns:
       *   'hour', value: 'demand' } } }`. It wins over what the DAG's instance schema declares
       *   (`group`, `view`); for one DAG, set it in `schemaOverrides.<dag>.parameters`.
       */
      createExecution: {
        component: null as (() => Promise<unknown>) | null,
        proposeName: null as ProposeExecutionName | null,
        tables: {} as Record<string, TablePresentationOverride>,
      },

      /**
       * Developer tools on the "create execution" screen: creating an execution with an uploaded
       * solution instead of running the solver.
       */
      isDeveloperMode: false,

      // Overridden from schema config when user enters the app (see general store setSchema + applySchemaConfigToAppConfig)
      solverConfig: {
        showSolverStep: true,
        defaultSolver: 'mip.gurobi',
      },
      configFieldsConfig: {
        showConfigFieldsStep: true,
        autoLoadValues: false,
      },
      executionSolvers: ['mip.gurobi'],
      configFields: [
        {
          key: 'timeLimit',
          title: 'projectExecution.steps.step7.time',
          placeholder: 'projectExecution.steps.step7.timeLimitPlaceholder',
          suffix: 'projectExecution.steps.step7.secondsSuffix',
          // Optional: set minutes: true to use/display timeLimit in minutes.
          type: 'number',
        },
      ],
      fileProcessors: {},

      /**
       * The app's own summary of the loaded execution, the strip at the head of the views of an
       * execution (input data, results, dashboards). By default it shows the creation date and
       * the solver under the name, and the execution's state as a badge. A function here gets the
       * execution and that default, and returns the `meta` line and/or the `badges` it shows
       * instead, e.g. a badge for the kind of run read from `execution.config`:
       *   executionSummary: (execution, defaults) => ({
       *     badges: [{ label: execution.config.mode, tone: 'info' }, ...defaults.badges],
       *   })
       */
      executionSummary: null as ExecutionSummaryResolver | null,

      // File extensions the instance upload accepts. Empty means the default
      // (json, xlsx, csv); narrow it to e.g. ['xlsx'] where only Excel is ever received.
      instanceFileFormats: [],

      enableAutoInstanceDashboard: false,
      enableAutoSolutionDashboard: false,

      tableDashboards: {
        instance: {},
        solution: {},
      },

      executionStates: {
        '1': {
          color: 'green',
          messageKey: 'executionTable.executionSolvedCorrectly',
          codeKey: 'executionTable.success',
        },
        '0': {
          color: 'purple',
          messageKey: 'executionTable.executionRunning',
          codeKey: 'executionTable.loading',
        },
        '-1': {
          color: 'red',
          messageKey: 'executionTable.executionError',
          codeKey: 'executionTable.error',
        },
        '-2': {
          color: 'red',
          messageKey: 'executionTable.executionStopped',
          codeKey: 'executionTable.error',
        },
        '-3': {
          color: 'red',
          messageKey: 'executionTable.executionNotStarted',
          codeKey: 'executionTable.error',
        },
        '-4': {
          color: 'orange',
          messageKey: 'executionTable.executionNotRun',
          codeKey: 'executionTable.notRunByUser',
        },
        '-5': {
          color: 'red',
          messageKey: 'executionTable.executionUnknownError',
          codeKey: 'executionTable.error',
        },
        '-6': {
          color: 'red',
          messageKey: 'executionTable.executionFailedSaving',
          codeKey: 'executionTable.error',
        },
        '2': {
          color: 'green',
          messageKey: 'executionTable.executionLoadedManually',
          codeKey: 'executionTable.success',
        },
        '-7': {
          color: 'red',
          messageKey: 'executionTable.executionQueued',
          codeKey: 'executionTable.loading',
        },
      },
      solutionStates: {
        1: {
          color: 'green',
          codeKey: 'executionTable.optimal',
          messageKey: 'executionTable.optimalTooltip',
        },
        5: {
          color: 'orange',
          codeKey: 'executionTable.timeLimit',
          messageKey: 'executionTable.timeLimitTooltip',
        },
        '-1': {
          color: 'red',
          codeKey: 'executionTable.infeasible',
          messageKey: 'executionTable.infeasibleTooltip',
        },
        '-3': {
          color: 'grey',
          codeKey: 'executionTable.unknown',
          messageKey: 'executionTable.unknownTooltip',
        },
        0: {
          color: 'grey',
          codeKey: 'executionTable.notSolved',
          messageKey: 'executionTable.notSolvedTooltip',
        },
        '-2': {
          color: 'red',
          codeKey: 'executionTable.unbounded',
          messageKey: 'executionTable.unboundedTooltip',
        },
        2: {
          color: 'green',
          codeKey: 'executionTable.feasible',
          messageKey: 'executionTable.feasibleTooltip',
        },
        3: {
          color: 'orange',
          codeKey: 'executionTable.memoryLimit',
          messageKey: 'executionTable.memoryLimitTooltip',
        },
        4: {
          color: 'orange',
          codeKey: 'executionTable.nodeLimit',
          messageKey: 'executionTable.nodeLimitTooltip',
        },
        '-5': {
          color: 'red',
          codeKey: 'executionTable.licensingProblem',
          messageKey: 'executionTable.licensingProblemTooltip',
        },
        '-4': {
          color: 'orange',
          codeKey: 'executionTable.notRunByUser',
          messageKey: 'executionTable.notRunByUserTooltip',
        },
      },
    },

    /**
     * Settings of each DAG, by DAG name, when `schema` (external config) lists several DAGs and
     * they do not all work the same way. Each entry may set:
     * - `parameters`: keys of `parameters` above with the DAG's value. Plain objects merge key by
     *   key (`etl: { useEtlBackend: true }` keeps the other `etl` settings); arrays and any other
     *   value replace the app's. `valuesJsonPath`, `schemaLabels`, `enableRolesManagement`,
     *   `allowEditRoles` and `showOpenIdUsername` apply to the whole application and are ignored.
     * - `dashboardLayout` / `instanceDashboardLayout`: the DAG's dashboard layouts.
     * A DAG without an entry uses the settings above. The schema config in Cornflow still sets the
     * solver and the config fields on top (see `solverConfig`).
     */
    schemaOverrides: {} as SchemaOverrides,
  },

  /**
   * Languages available in the Settings selector, in the order listed.
   * To restrict the application to specific languages, list only their codes,
   * e.g. `['en', 'es']` for English and Spanish only.
   *
   * Supported codes: 'en', 'es', 'fr', 'pt' (see `CORE_LANGUAGES` in `plugins/languages.ts`).
   * If empty, all supported languages are shown; unsupported codes are ignored.
   */
  languages: ['en', 'es'] as string[],

  /**
   * Files shown in the Help Center download list.
   * Each entry renders as a download link with an icon.
   * Use `{lang}` in `publicPath` for language-aware files.
   */
  helpMenuFiles: [
    {
      labelKey: 'helpMenu.download',
      publicPath: 'manual/user_manual_{lang}.pdf',
      downloadName: 'user_manual.pdf',
    },
  ] as HelpMenuDownloadableFile[],

  /** Drawer links for extra dashboard tabs (title + route). Usually paired with `dashboardRoutes`. */
  dashboardPages: [],
  /** Child routes under `/` for custom dashboards; import your views here per project. */
  dashboardRoutes: [],
  dashboardLayout: [],

  // Instance dashboard configuration (for input data)
  instanceDashboardPages: [],
  instanceDashboardRoutes: [],
  instanceDashboardLayout: [],

  /** Sub-sections to add inside frontend-automation sections (section id -> list of extra views). */
  frontendAutomationSectionSubsections: {} as Record<
    string,
    FrontendAutomationSubsectionDef[]
  >,

  // App-specific sections: top-level sections and subsections (like Agent).
  // Built dynamically in router and drawer. Same pattern as dashboard/instanceDashboard
  // but for standalone sections, not nested under instance/result.
  appSections: [] as AppSectionDef[],
})

class Config {
  private config: ReturnType<typeof createAppConfig> | null = null

  constructor() {
    // Don't initialize in constructor
  }

  // Initialize or update config
  updateConfig() {
    this.config = createAppConfig()
  }

  private ensureConfig() {
    if (!this.config) {
      this.config = createAppConfig()
    }
    return this.config
  }

  getCore() {
    return this.ensureConfig().core
  }

  getDashboardPages() {
    return this.ensureConfig().dashboardPages
  }

  getDashboardRoutes() {
    return this.ensureConfig().dashboardRoutes
  }

  getDashboardLayout() {
    return this.ensureConfig().dashboardLayout
  }

  getInstanceDashboardPages() {
    return this.ensureConfig().instanceDashboardPages
  }

  getInstanceDashboardRoutes() {
    return this.ensureConfig().instanceDashboardRoutes
  }

  getInstanceDashboardLayout() {
    return this.ensureConfig().instanceDashboardLayout
  }

  /** App-specific sections for the drawer menu. */
  getAppSections(): AppSectionMenuItem[] {
    const sections = this.ensureConfig().appSections || []
    return sections.map(mapAppSectionDefToMenuItem)
  }

  /**
   * Route prefixes for app-specific pages that require a selected execution.
   * Used by IndexView to redirect to history when the instance is cleared.
   */
  getInstanceDependentAppRoutePrefixes(): string[] {
    const sections = this.ensureConfig().appSections || []
    return collectInstanceDependentAppRoutePrefixes(sections)
  }

  /**
   * Route prefixes for app-specific pages that show a loading overlay on enter.
   * Used by AppView and `useAppSectionPageReady()`.
   */
  getLoadingOnEnterAppRoutePrefixes(): string[] {
    const sections = this.ensureConfig().appSections || []
    return collectLoadingOnEnterAppRoutePrefixes(sections)
  }

  /** Whether the given path belongs to an app section with `showsLoadingOnEnter`. */
  isAppSectionShowsLoadingOnEnter(path: string): boolean {
    return this.getLoadingOnEnterAppRoutePrefixes().some((prefix) =>
      path.startsWith(prefix),
    )
  }

  /** Routes for app-specific sections (and their subPages). Used by the router. */
  getAppSectionRoutes(): RouteRecordRaw[] {
    const sections = this.ensureConfig().appSections || []
    const routes: RouteRecordRaw[] = []

    for (const section of sections) {
      const route = mapAppSectionDefToRoute(section)
      if (route) routes.push(route)

      for (const subPage of section.subPages || []) {
        const subRoute = mapAppSectionDefToRoute(subPage)
        if (subRoute) routes.push(subRoute)
      }
    }

    return routes
  }

  /** Sub-sections for a frontend-automation section (for drawer menu and route resolution). */
  getFrontendAutomationSectionSubsections(
    sectionId: string,
  ): FrontendAutomationSubsectionDef[] {
    const map = this.ensureConfig().frontendAutomationSectionSubsections ?? {}
    return map[sectionId] ?? []
  }

  getHelpMenuFiles(): HelpMenuDownloadableFile[] {
    return this.ensureConfig().helpMenuFiles ?? []
  }

  getLanguages(): string[] {
    return this.ensureConfig().languages ?? []
  }
}

const appConfig = new Config()
export default appConfig
