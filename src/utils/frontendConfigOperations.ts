/**
 * frontendConfigOperations.ts — The operations a block of `GET /external/frontend-config/` declares.
 *
 * Besides `etl` and `executions`, the frontend config can carry blocks that premium modules read,
 * indexed by DAG name like the others (e.g. `{ "<block>": { "<dag>": { exists, get_item, … } } }`).
 * Each operation of such a block (`get_item`, `post_item`, `get_list`…) follows the conventions of
 * frontend automation: an `url` and a `method`, the query argument that carries the DAG
 * (`schema_arg`), query `parameters` with `is_filter`/`filter_info`, and the JSON schema of the
 * fields the answer adds (`response_detail_fields`), with translated titles. This file reads those
 * conventions; what each block means is up to the module that reads it. See the README,
 * "Operations of the frontend config".
 */
import type { FrontendConfig } from '@cornflow-ui/core/utils/frontendConfig'

/** A text as one string or by language (`{ en, es, fr }`). */
export type TranslatableText = string | Record<string, string>

/** How a query parameter filters a list (frontend automation's `filter_info`). */
export interface FrontendConfigFilterInfo {
  /** The field the parameter filters on. */
  filters_on?: string | null
  /** e.g. `string_eq`, `datetime_gte`, `datetime_lte`. */
  filter_type?: string
  /** The other end of a range filter (e.g. `start_date` ↔ `end_date`). */
  symmetric?: string | null
}

/** A query parameter of an operation, in the format of frontend automation. */
export interface FrontendConfigParameter {
  name: string
  in?: string
  type?: string
  format?: string
  title?: TranslatableText
  required?: boolean
  'x-nullable'?: boolean
  is_filter?: boolean
  filter_info?: FrontendConfigFilterInfo
}

/** One field of `response_detail_fields`. Extra keys mark what a module reads from it. */
export interface FrontendConfigDetailField {
  type?: string
  format?: string
  title?: TranslatableText
  [key: string]: unknown
}

/** JSON schema of the fields an answer adds to the base fields of its concept. */
export interface FrontendConfigDetailFields {
  type?: string
  properties?: Record<string, FrontendConfigDetailField>
  required?: string[]
}

/** An operation the backend offers the user, as a block of the frontend config declares it. */
export interface FrontendConfigOperation {
  /** The endpoint, under `/external` (e.g. `/external/items/` or `/items/`). */
  url: string
  /** The HTTP method (`GET`, `POST`, `PUT`, `DELETE`). */
  method: string
  /** Query argument that carries the DAG; `null` or absent when none is sent. */
  schema_arg?: string | null
  parameters?: FrontendConfigParameter[]
  response_detail_fields?: FrontendConfigDetailFields
}

/** One field of `response_detail_fields`, in the order the schema declares it. */
export interface DetailFieldDescriptor {
  key: string
  title: TranslatableText
  type?: string
  format?: string
  /** The field as declared, with the keys a module may read (e.g. a mark of its own). */
  field: FrontendConfigDetailField
}

/** The two parameters of a date range filter of a list. */
export interface DateRangeFilter {
  /** The parameter of the first day (`datetime_gte`). */
  from: FrontendConfigParameter
  /** The parameter of the last day (`datetime_lte`). */
  to: FrontendConfigParameter
}

/** A request ready for the API client: the path under `/external` and its query. */
export interface FrontendConfigRequest {
  method: string
  /** The path the client puts under `/external`. Holds the query when the method is not `GET`. */
  path: string
  /** The query of a `GET`, which the client sends as its parameters. */
  params: Record<string, string>
}

/** The prefix of the URLs the frontend config declares, which the API client already adds. */
const EXTERNAL_PREFIX = /^\/external(?=\/|$)/

/**
 * The block `block` of the frontend config for the DAG `schema`, or null when the answer has none
 * (no answer, no block, no entry for the DAG, or an entry that is not an object).
 */
export function frontendConfigBlockOfDag<T extends object = Record<string, unknown>>(
  frontendConfig: FrontendConfig | null | undefined,
  block: string,
  schema: string,
): T | null {
  const byDag = frontendConfig?.[block]
  if (!byDag || typeof byDag !== 'object') return null
  const entry = (byDag as Record<string, unknown>)[schema]
  return entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as T) : null
}

/**
 * True when `value` is an operation the user may call: an object with an `url`. A role without the
 * operation gets it left out or as `null`.
 */
export function isFrontendConfigOperation(value: unknown): value is FrontendConfigOperation {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as FrontendConfigOperation).url === 'string' &&
    (value as FrontendConfigOperation).url.trim() !== ''
  )
}

/** The path of an operation for the API client, which puts it under `/external` itself. */
export function frontendConfigOperationPath(operation: FrontendConfigOperation): string {
  const path = operation.url.trim().replace(EXTERNAL_PREFIX, '')
  return path.startsWith('/') ? path : `/${path}`
}

/**
 * The request of an operation: its method, its path and its query. The query carries `schema` in
 * the operation's `schema_arg`, when it has one, plus `query` (values left `null`, `undefined` or
 * empty are not sent). A `GET` gets the query as the client's parameters; any other method in the
 * path, since the client only sends parameters on a `GET`.
 */
export function resolveFrontendConfigRequest(
  operation: FrontendConfigOperation,
  {
    schema,
    query = {},
  }: { schema?: string; query?: Record<string, unknown> } = {},
): FrontendConfigRequest {
  const method = (operation.method || 'GET').toUpperCase()
  const params: Record<string, string> = {}
  if (operation.schema_arg && schema) params[operation.schema_arg] = schema
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue
    params[key] = String(value)
  }
  const path = frontendConfigOperationPath(operation)
  if (method === 'GET' || Object.keys(params).length === 0) {
    return { method, path, params: method === 'GET' ? params : {} }
  }
  const separator = path.includes('?') ? '&' : '?'
  return {
    method,
    path: `${path}${separator}${new URLSearchParams(params).toString()}`,
    params: {},
  }
}

/** The fields of `response_detail_fields`, in the order declared, each titled by its key at least. */
export function detailFieldsOf(
  operation: FrontendConfigOperation | null | undefined,
): DetailFieldDescriptor[] {
  const properties = operation?.response_detail_fields?.properties
  if (!properties || typeof properties !== 'object') return []
  return Object.entries(properties)
    .filter(([, field]) => field && typeof field === 'object')
    .map(([key, field]) => ({
      key,
      title: field.title ?? key,
      type: field.type,
      format: field.format,
      field,
    }))
}

/** The query parameters of an operation that filter its answer (`is_filter`). */
export function filterParametersOf(
  operation: FrontendConfigOperation | null | undefined,
): FrontendConfigParameter[] {
  const parameters = operation?.parameters
  if (!Array.isArray(parameters)) return []
  return parameters.filter(
    (parameter) =>
      parameter &&
      typeof parameter.name === 'string' &&
      (parameter.in === undefined || parameter.in === 'query') &&
      parameter.is_filter === true,
  )
}

/**
 * The date range filter of a list: a `datetime_gte` parameter and a `datetime_lte` one, each
 * naming the other as `symmetric`. Null when the operation has no such pair.
 */
export function dateRangeFilterOf(
  operation: FrontendConfigOperation | null | undefined,
): DateRangeFilter | null {
  const filters = filterParametersOf(operation)
  for (const from of filters) {
    if (from.filter_info?.filter_type !== 'datetime_gte') continue
    const to = filters.find(
      (candidate) =>
        candidate.filter_info?.filter_type === 'datetime_lte' &&
        candidate.name === from.filter_info?.symmetric &&
        candidate.filter_info?.symmetric === from.name,
    )
    if (to) return { from, to }
  }
  return null
}
