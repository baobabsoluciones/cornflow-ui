/**
 * What a running deployment is made of: the configuration it took (app config, values.json or
 * the environment), the schemas it works on, the languages it shows, its own sections, the
 * modules it registered, what its backend says about each DAG and the texts it has.
 *
 * The end-to-end suite reads it to know what a deployment has to show: a step, a column or a
 * section that the configuration turns on and is not on the screen is a fault, one it turns off
 * must not be there. It is published once the app starts as `window.cornflowUi.describe()`, only
 * on the pages of the suite: they carry a mark the app looks for (`publishAppDescription`).
 *
 * It carries data only: functions and components are left out, and of the sign-in settings only
 * the provider type is kept.
 */
import { getActivePinia } from 'pinia'
import config from '@cornflow-ui/core/config'
import appConfig from '@/app/config'
import * as appRoles from '@/app/rolesConfig'
import { getRegisteredPremiumModules } from '@cornflow-ui/core/plugins/extensions'
import i18n from '@cornflow-ui/core/plugins/i18n'
import {
  readConfiguredLanguages,
  resolveVisibleLanguages,
} from '@cornflow-ui/core/plugins/languages'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import type { FrontendConfig } from '@cornflow-ui/core/utils/frontendConfig'
import {
  resolveSchemaParameters,
  type SchemaOverrides,
} from '@cornflow-ui/core/utils/schemaOverrides'

export interface AppDescription {
  name: string
  /** DAGs the deployment works on; the first is the one it opens with. */
  schemas: string[]
  authType: string
  /**
   * The backend the app talks to, as it took it (values.json or the environment): the suite
   * prepares and cleans up its data there, so both work on the same one.
   */
  backendUrl: string
  hasExternalApp: boolean
  isDeveloperMode: boolean
  /** The staging notice runs along the top of every page (`isStagingEnvironment`). */
  isStagingEnvironment: boolean
  /** Codes of the languages the user can choose. */
  languages: string[]
  /** Ids of the modules registered at start-up (frontend automation, premium modules). */
  modules: string[]
  /**
   * The `core` block of the app config, data only. Its `parameters` are those of the DAG active
   * when it is read, with what that DAG's schema config in Cornflow adds (solvers, config fields).
   */
  core: Record<string, unknown>
  /**
   * Per DAG of `schemas`, its `parameters`: the app's, with its `core.schemaOverrides` entry on
   * top, as the app sets them when that DAG is picked. What its schema config in Cornflow adds is
   * not in them: the app reads it only for the DAG active (`core.parameters`).
   */
  parametersBySchema: Record<string, Record<string, unknown>>
  appSections: unknown[]
  /**
   * Per role, what it cannot reach and where it lands (`@/app/rolesConfig`): `forbidden_views`,
   * `forbidden_endpoints`, `defaultView` and the DAGs whose executions it only reads
   * (`read_only_schemas`). A role it does not name has no restriction.
   */
  rolesConfig: Record<string, unknown>
  helpMenuFiles: unknown[]
  dashboards: { solution: unknown[]; instance: unknown[] }
  /**
   * What the backend tells the interface about each DAG (`GET /external/frontend-config/`): the
   * load filters its ETL asks for and the endpoints its executions are read from. The app asks for
   * it once the user signs in; null before that, and when the backend has no such endpoint (then
   * there are no load filters and every execution is read from Cornflow).
   */
  frontendConfig: FrontendConfig | null
  /**
   * The master tables the app has from frontend automation (`/external/frontend-automation/`), as
   * it took them: per table, its title, section, group and DAGs, and the endpoint of each
   * operation it allows (`get_list`, `download_excel_table`…); and the sections and groups of the
   * menu, in their order. Null until the app has asked, once the user signs in; no tables where
   * the backend has no frontend automation.
   */
  masterData: MasterDataDescription | null
  /**
   * The first-level keys of the texts the app has, in any language: those of core, the project's
   * own and the modules'. A text key starts with one of them (`createExecution.title`).
   */
  i18nNamespaces: string[]
}

/**
 * `value` with what is not data left out: functions, and an object inside itself (a cycle). An
 * object met in two places that do not hold each other is kept in both.
 */
export function plainData(value: unknown): unknown {
  // The objects that hold the one being read, from the outermost.
  const ancestors: object[] = []
  const text = JSON.stringify(value, function (this: object, _key, item: unknown) {
    if (typeof item === 'function' || typeof item === 'symbol') return undefined
    if (!item || typeof item !== 'object') return item
    while (ancestors.length && ancestors[ancestors.length - 1] !== this) ancestors.pop()
    if (ancestors.includes(item)) return undefined
    ancestors.push(item)
    return item
  })
  return text === undefined ? null : JSON.parse(text)
}

/** Calls an optional getter of the app config: a client's own config may not have it. */
function fromAppConfig<T>(getter: string, fallback: T): T {
  const read = (appConfig as unknown as Record<string, unknown>)[getter]
  return typeof read === 'function' ? (read.call(appConfig) as T) : fallback
}

/** A master table, as `describe()` gives it. */
export interface MasterTableDescription {
  /** As the backend gives it: a text, or one per language. */
  title: unknown
  section: string | null
  /** The key of its group, if it is in one. */
  group: string | null
  /** The DAGs it is for; null for every DAG. */
  schemas: string[] | null
  /**
   * The table of the data it stands for (`model_table_name`), which the create-execution review
   * matches the loaded tables with, as well as by its key; null when it has none.
   */
  modelTableName: string | null
  /** Each operation it allows, by name: its endpoint, HTTP method and parameters. */
  operations: Record<
    string,
    { url: string; method: string; parameters: MasterParameterDescription[] }
  >
}

/** A parameter of an operation of a master table. */
export interface MasterParameterDescription {
  name: string
  /** Where it goes (`query`, `path`…); `query` when the backend does not say. */
  in: string
  /** Its default value, which the app sends; null when it has none. */
  default: unknown
  /** What it filters by, for a filter (`filter_info.filter_type`: `limit`, `offset`…). */
  filterType: string | null
}

export interface MasterDataDescription {
  tables: Record<string, MasterTableDescription>
  sections: unknown[]
  groups: unknown[]
}

/** The master tables the store took from frontend automation; null before it asked. */
function readMasterData(): MasterDataDescription | null {
  if (!getActivePinia()) return null
  const store = useGeneralStore()
  if (!store.rawConfigurations) return null
  const raw = (store.rawConfigurations.masterData ?? {}) as Record<string, any>
  const tables = Object.fromEntries(
    Object.entries(raw).map(([key, table]) => {
      const operations = Object.fromEntries(
        Object.entries(table ?? {})
          .filter(([, value]: [string, any]) => value && typeof value === 'object' && value.url)
          .map(([name, value]: [string, any]) => [
            name,
            {
              url: String(value.url),
              method: String(value.http_method ?? 'get'),
              parameters: Array.isArray(value.parameters)
                ? value.parameters.map(
                    (parameter: any): MasterParameterDescription => ({
                      name: String(parameter?.name ?? parameter),
                      in: String(parameter?.in || 'query'),
                      default: plainData(parameter?.default ?? null),
                      filterType: parameter?.is_filter
                        ? (parameter?.filter_info?.filter_type ?? null)
                        : null,
                    }),
                  )
                : [],
            },
          ]),
      )
      return [
        key,
        {
          title: plainData(table?._originalTitle ?? table?.title ?? key),
          section: table?.section ?? null,
          group: table?._groupKey ?? null,
          schemas: Array.isArray(table?.schemas) ? [...table.schemas] : null,
          modelTableName: table?.model_table_name ? String(table.model_table_name) : null,
          operations,
        },
      ]
    }),
  )
  return {
    tables,
    sections: (plainData(store.masterDataSections ?? []) as unknown[]) ?? [],
    groups: (plainData(store.masterDataGroups ?? []) as unknown[]) ?? [],
  }
}

/** What the backend said about each DAG, as the store keeps it. None before the store exists. */
function readFrontendConfig(): FrontendConfig | null {
  if (!getActivePinia()) return null
  return plainData(useGeneralStore().frontendConfig) as FrontendConfig | null
}

/**
 * The `parameters` of each DAG, as `applyAppConfigForSchema` of the store sets them: the app's own
 * (before any DAG changed them) with the DAG's `schemaOverrides` entry on top.
 */
function readParametersBySchema(
  schemas: string[],
): Record<string, Record<string, unknown>> {
  const core = appConfig.getCore() as {
    parameters: Record<string, unknown>
    schemaOverrides?: SchemaOverrides
  }
  const base = getActivePinia()
    ? (useGeneralStore().appParametersBase as Record<string, unknown>)
    : core.parameters
  const overrides = core.schemaOverrides ?? {}
  return Object.fromEntries(
    schemas.map((schema) => [
      schema,
      plainData(
        resolveSchemaParameters(base, schema, overrides[schema]?.parameters),
      ) as Record<string, unknown>,
    ]),
  )
}

/** The first-level keys of the messages of every language, sorted. */
function readI18nNamespaces(): string[] {
  const namespaces = new Set<string>()
  for (const locale of i18n.global.availableLocales) {
    for (const key of Object.keys(i18n.global.getLocaleMessage(locale) ?? {})) {
      namespaces.add(key)
    }
  }
  return [...namespaces].sort((a, b) => a.localeCompare(b))
}

export function describeApp(): AppDescription {
  const schemas = config.schemas.length ? config.schemas : [config.schema].filter(Boolean)
  return {
    name: config.name,
    schemas,
    authType: config.auth.type,
    backendUrl: config.backend,
    hasExternalApp: config.hasExternalApp,
    isDeveloperMode: config.isDeveloperMode,
    isStagingEnvironment: config.isStagingEnvironment,
    languages: resolveVisibleLanguages(readConfiguredLanguages(appConfig)).map(
      (language) => language.code,
    ),
    modules: getRegisteredPremiumModules().map((module) => module.id),
    core: plainData(appConfig.getCore()) as Record<string, unknown>,
    parametersBySchema: readParametersBySchema(schemas),
    appSections: plainData(fromAppConfig('getAppSections', [])) as unknown[],
    // The default export, by name: a project's `rolesConfig` may not have one, and then has none.
    rolesConfig: (plainData(
      (appRoles as { default?: unknown }).default ?? {},
    ) ?? {}) as Record<string, unknown>,
    helpMenuFiles: plainData(fromAppConfig('getHelpMenuFiles', [])) as unknown[],
    dashboards: {
      solution: plainData(fromAppConfig('getDashboardPages', [])) as unknown[],
      instance: plainData(fromAppConfig('getInstanceDashboardPages', [])) as unknown[],
    },
    frontendConfig: readFrontendConfig(),
    masterData: readMasterData(),
    i18nNamespaces: readI18nNamespaces(),
  }
}

declare global {
  interface Window {
    cornflowUi?: { describe: () => AppDescription }
    /** Set by the end-to-end suite before the app starts: only then is `cornflowUi` published. */
    __cornflowE2E?: boolean
  }
}

/**
 * Publishes `window.cornflowUi.describe()` for the end-to-end suite, which marks its pages
 * (`window.__cornflowE2E`) before the app starts. On any other page, as in production, nothing is
 * published. Each call of `describe()` describes the app as it is then.
 */
export function publishAppDescription(): void {
  if (window.__cornflowE2E !== true) return
  window.cornflowUi = Object.freeze({ describe: describeApp })
}
