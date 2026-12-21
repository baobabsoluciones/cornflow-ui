import client from '@cornflow-ui/core/api/Api'
import { Execution } from '@cornflow-ui/core/models/Execution'
import { LoadedExecution } from '@cornflow-ui/core/models/LoadedExecution'
import getUserFullName from '@cornflow-ui/core/utils/user'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import InstanceRepository from './InstanceRepository'
import {
  formatDateForFilename,
  normalizeBackendDate,
} from '@cornflow-ui/core/utils/date'
import {
  getApiErrorMessageFromContent,
  getMessageFromResponseContentOrNull,
} from '@cornflow-ui/core/utils/i18nUtils'
import {
  resolveExecutionEndpoint,
  type ExecutionEndpoint,
  type ExecutionEndpointKey,
} from '@cornflow-ui/core/utils/executionEndpoints'
import {
  combineExecutionDataFilters,
  dataFilterQuery,
  parseExecutionDataFilter,
  type ExecutionDataFilterSelection,
} from '@cornflow-ui/core/utils/executionDataFilter'

function pickDownloadReturnValue(
  experiment: any,
  onlySolution: boolean,
  onlyInstance: boolean,
): any {
  if (onlySolution) return experiment.solution
  if (onlyInstance) return experiment.instance
  return experiment
}

/**
 * Possible `status` values returned by `GET /execution/files/<id>/` when the file
 * is not delivered (HTTP 400). See README — Execution files download.
 */
type BackendFilesUnavailableStatus = 0 | -1 | -2 | -3

type BackendFilesAttempt =
  /** Backend returned a zip and it was saved to disk. */
  | { kind: 'downloaded' }
  /**
   * Backend says no file is available for this execution. Caller should fall back
   * to the local Excel-build flow. Covers `status: 0`, `status: -1`, and HTTP 501.
   */
  | { kind: 'fallback'; reason: string }

/** Error thrown when execution files need regeneration and polling timed out. */
export class ExecutionFilesRegenerationError extends Error {
  constructor(
    public readonly i18nKey: string,
    message?: string,
  ) {
    super(message ?? i18nKey)
    this.name = 'ExecutionFilesRegenerationError'
  }
}

const DEFAULT_REGEN_POLL_INTERVAL_MS = 5_000
const DEFAULT_REGEN_POLL_TIMEOUT_MS = 120_000

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = filename
  a.click()
  URL.revokeObjectURL(objectUrl)
}

async function readJsonStatusFromBlob(
  blob: Blob,
): Promise<{ status?: BackendFilesUnavailableStatus; error?: string }> {
  try {
    const text = await blob.text()
    return JSON.parse(text)
  } catch {
    return {}
  }
}

/** Shape returned by `client.getBlob` for the execution-files endpoint. */
type BlobResponse = { status: number; blob: Blob; filename?: string }

/** `true` while the backend reports the file is still being regenerated. */
function isRegenerating(status?: BackendFilesUnavailableStatus): boolean {
  return status === -2 || status === -3
}

/**
 * Polls `fetchOnce` until the file is ready, the backend reports the file is no
 * longer available, or `pollTimeoutMs` elapses. Triggers the download on success.
 * Returns the resolved attempt, or `null` when polling timed out.
 */
async function pollForRegeneratedFiles(
  fetchOnce: () => Promise<BlobResponse>,
  fallbackFilename: string,
  pollIntervalMs: number,
  pollTimeoutMs: number,
): Promise<BackendFilesAttempt | null> {
  const start = Date.now()
  while (Date.now() - start < pollTimeoutMs) {
    await sleep(pollIntervalMs)
    const polled = await fetchOnce()
    if (polled.status === 200) {
      triggerBlobDownload(polled.blob, polled.filename || `${fallbackFilename}.zip`)
      return { kind: 'downloaded' }
    }
    if (polled.status !== 400) {
      // Unexpected status while polling → bail out.
      break
    }
    const { status: pollStatus } = await readJsonStatusFromBlob(polled.blob)
    // Still regenerating → keep polling.
    if (isRegenerating(pollStatus)) continue
    // Backend no longer offers the file → fall back to the local build.
    if (pollStatus === 0 || pollStatus === -1) {
      return { kind: 'fallback', reason: `app-status-${pollStatus}` }
    }
    // Anything else → stop polling and fall through.
    break
  }
  return null
}

/**
 * Where `key` on the executions of `schema` (by default the active DAG) is sent: the endpoint the
 * backend declares in the frontend config, or Cornflow's (see `resolveExecutionEndpoint`).
 */
function executionEndpoint(
  key: ExecutionEndpointKey,
  id?: string,
  schema?: string,
): ExecutionEndpoint {
  const store = useGeneralStore()
  return resolveExecutionEndpoint(
    store.frontendConfig,
    schema ?? store.getSchemaName,
    key,
    id,
  )
}

function getFrom(endpoint: ExecutionEndpoint, query: Record<string, string> = {}) {
  return client.get(endpoint.path, query, {}, endpoint.isExternal)
}

/** Most executions a list with a date range brings (the newest first). */
export const EXECUTIONS_LIST_LIMIT = 100

export default class ExecutionRepository {
  /**
   * Get executions created on the given date range. `filterParams` (the picked executions history
   * filters) travel as extra query parameters. The list of the DAG `name` comes from the `get_list`
   * endpoint the backend declares for it, from `executionsListEndpoint` when the app declares one,
   * and from `GET /execution/` otherwise.
   */
  async getExecutions(
    name: string,
    dateFrom: string,
    dateTo: string,
    filterParams: Record<string, string> = {},
  ): Promise<Execution[]> {
    const queryParams: {
      schema: string
      limit: number
      creation_date_lte?: string
      creation_date_gte?: string
      [filterKey: string]: string | number | undefined
    } = {
      ...filterParams,
      schema: name,
      limit: EXECUTIONS_LIST_LIMIT,
    }

    if (dateTo) {
      queryParams.creation_date_lte = dateTo
    }

    if (dateFrom) {
      queryParams.creation_date_gte = dateFrom
    }

    if (!dateTo && !dateFrom) {
      queryParams.limit = 15
    }

    const endpoint = executionEndpoint('get_list', undefined, name)
    const response = await client.get(
      endpoint.path,
      queryParams,
      {},
      endpoint.isExternal,
    )

    if (response.status === 200) {
      const executions = response.content
      return executions.map((execution: any) => {
        const logStatusCode = execution.log
          ? execution.log
          : { sol_code: -3, status_code: -3, status_message: '' }
        return new Execution({
          message: execution.message,
          createdAt: normalizeBackendDate(execution.created_at),
          config: execution.config,
          state: execution.state,
          solution_state: logStatusCode,
          name: execution.name,
          description: execution.description,
          indicators: execution.indicators,
          dataHash: execution.data_hash,
          schema: execution.schema,
          instanceId: execution.instance_id,
          id: execution.id,
          userId: execution.user_id,
          userName: execution.username,
          userFirstName: execution.first_name,
          userLastName: execution.last_name,
          finishedAt: normalizeBackendDate(execution.updated_at),
        })
      })
    } else {
      throw new Error('Error getting executions')
    }
  }

  /**
   * Lightweight poll: returns just the execution metadata (no `/data/`,
   * no instance fetch). Used by `autoLoadExecutions` to check whether a
   * still-running execution has finished without re-pulling MB of payload
   * every 4 seconds for 500k-row instances.
   */
  async getExecutionState(
    id: string,
  ): Promise<{ state: number; id: string } | null> {
    const response = await getFrom(executionEndpoint('get_detail', id))
    if (response.status === 200) {
      const exec = response.content
      return { state: exec.state, id: exec.id }
    }
    // The API client only throws on 401 (see Api.ts); for 403/503/5xx it
    // resolves with a non-200 status. Throw here so the polling loop in
    // `autoLoadExecutions` can stop retrying instead of hammering a failing
    // endpoint every few seconds.
    throw new Error(`Error getting execution state (HTTP ${response.status})`)
  }

  /**
   * Get the full data of an execution by id. An execution the backend gives in parts (see
   * `utils/executionDataFilter.ts`) is read for `selection`, the value picked, or for the one the
   * backend picks without it.
   */
  async loadExecution(
    id: string,
    selection: ExecutionDataFilterSelection | null = null,
  ): Promise<LoadedExecution> {
    const query = dataFilterQuery(selection)
    // The data endpoint has no user nor last update; the details endpoint (the history's) does.
    const [response, details] = await Promise.all([
      getFrom(executionEndpoint('get_data', id), query),
      getFrom(executionEndpoint('get_detail', id)).catch(() => null),
    ])
    const detail = details?.status === 200 ? details.content : {}

    if (response.status === 200) {
      const execution = response.content
      // Guard against a partial/corrupted response (seen with HTTP2 stream
      // errors): without instance_id we would otherwise fire a doomed request
      // to `/instance/undefined/data/`.
      if (!execution.instance_id) {
        throw new Error('Execution response is missing instance_id')
      }
      const instanceRepository = new InstanceRepository()
      const instanceData = await instanceRepository.getInstanceData(
        execution.instance_id,
        executionEndpoint('get_instance_data', execution.instance_id),
        query,
      )
      const instance = instanceData?.instance
      if (instance) {
        const store = useGeneralStore()
        const { Solution, Experiment } = store.appConfig
        const kpis =
          store.appConfig.parameters?.enableKpisResponseMerge &&
          execution.kpis
            ? execution.kpis
            : null
        const solution = new Solution(
          execution.id,
          execution.data,
          store.schemaConfig.solutionSchema,
          store.schemaConfig.solutionChecksSchema,
          store.getSchemaName,
          execution.checks,
          kpis,
        )
        const experiment = new Experiment(instance, solution)
        return new LoadedExecution({
          experiment,
          executionId: execution.id,
          name: execution.name,
          description: execution.description,
          createdAt: normalizeBackendDate(execution.created_at),
          state: execution.state,
          message: execution.message,
          solutionState: execution.log ?? null,
          config: execution.config,
          finishedAt: normalizeBackendDate(detail.updated_at) ?? null,
          userName: detail.username ?? null,
          userFullName:
            getUserFullName(detail.first_name, detail.last_name) || detail.username || null,
          dataFilter: combineExecutionDataFilters(
            parseExecutionDataFilter(execution.data_filter),
            instanceData.dataFilter ?? null,
          ),
        })
      } else {
        throw new Error('Error loading instance')
      }
    } else {
      throw new Error('Error loading execution')
    }
  }

  /**
   * Try to download a backend-generated execution zip via `GET /execution/files/<id>/`.
   * Decision tree follows the contract documented in README — Execution files download.
   * On `status: -2`/`-3`, regeneration is triggered and the endpoint is polled until
   * the file is ready or the timeout elapses.
   */
  private async tryDownloadBackendExecutionFiles(
    id: string,
    fallbackFilename: string,
    pollIntervalMs: number = DEFAULT_REGEN_POLL_INTERVAL_MS,
    pollTimeoutMs: number = DEFAULT_REGEN_POLL_TIMEOUT_MS,
  ): Promise<BackendFilesAttempt> {
    const fetchOnce = () => client.getBlob(`/execution/files/${id}/`)

    const { status, blob, filename } = await fetchOnce()

    if (status === 200) {
      triggerBlobDownload(blob, filename || `${fallbackFilename}.zip`)
      return { kind: 'downloaded' }
    }

    if (status === 501) {
      return { kind: 'fallback', reason: 'execution-files-deactivated' }
    }

    if (status === 400) {
      return this.resolveBackendFilesHttp400(
        id,
        blob,
        fetchOnce,
        fallbackFilename,
        pollIntervalMs,
        pollTimeoutMs,
      )
    }

    const fallbackMsg = await readJsonStatusFromBlob(blob)
    throw new Error(
      fallbackMsg.error ?? `Error downloading execution files (HTTP ${status})`,
    )
  }

  /**
   * Handles the HTTP 400 branch of {@link tryDownloadBackendExecutionFiles}:
   * inspects the app `status`, falls back when no file is available, and triggers
   * regeneration + polling when the file is still being produced.
   */
  private async resolveBackendFilesHttp400(
    id: string,
    blob: Blob,
    fetchOnce: () => Promise<BlobResponse>,
    fallbackFilename: string,
    pollIntervalMs: number,
    pollTimeoutMs: number,
  ): Promise<BackendFilesAttempt> {
    const { status: appStatus } = await readJsonStatusFromBlob(blob)

    if (appStatus === 0 || appStatus === -1) {
      return { kind: 'fallback', reason: `app-status-${appStatus}` }
    }

    if (!isRegenerating(appStatus)) {
      const fallbackMsg = await readJsonStatusFromBlob(blob)
      throw new Error(
        fallbackMsg.error ?? `Error downloading execution files (HTTP 400)`,
      )
    }

    const schema = await this.getExecutionSchema(id)
    await this.startDataCheckKpisForExecution(id, schema)
    const polled = await pollForRegeneratedFiles(
      fetchOnce,
      fallbackFilename,
      pollIntervalMs,
      pollTimeoutMs,
    )
    if (polled) return polled

    throw new ExecutionFilesRegenerationError(
      'executionTable.filesRegenerationTimeout',
    )
  }

  /**
   * Builds and downloads the Excel of an execution. An execution the backend gives in parts is
   * read for `selection`, the value picked on screen.
   */
  async getDataToDownload(
    id: string,
    onlySolution: boolean = true,
    onlyInstance: boolean = true,
    selection: ExecutionDataFilterSelection | null = null,
  ): Promise<any> {
    const store = useGeneralStore()
    const useBackend =
      store.appConfig.parameters?.useBackendExecutionFilesDownload === true

    if (useBackend) {
      const attempt = await this.tryDownloadBackendExecutionFiles(id, id)
      if (attempt.kind === 'downloaded') return null
      // 'fallback' → continue with local Excel build below. A pending
      // regeneration that times out throws ExecutionFilesRegenerationError
      // and propagates to the caller.
    }

    const query = dataFilterQuery(selection)
    const response = await getFrom(executionEndpoint('get_data', id), query)

    if (response.status === 200) {
      const execution = response.content
      const instanceRepository = new InstanceRepository()
      const instanceData = await instanceRepository.getInstanceData(
        execution.instance_id,
        executionEndpoint('get_instance_data', execution.instance_id),
        query,
      )
      const instance = instanceData?.instance
      if (instance) {
        const { Solution, Experiment } = store.appConfig
        const kpis =
          store.appConfig.parameters?.enableKpisResponseMerge &&
          execution.kpis
            ? execution.kpis
            : null
        const solution = new Solution(
          execution.id,
          execution.data,
          store.schemaConfig.solutionSchema,
          store.schemaConfig.solutionChecksSchema,
          store.getSchemaName,
          execution.checks,
          kpis,
        )

        const experiment = new Experiment(instance, solution)
        const filename =
          execution.name.toLowerCase().replaceAll(' ', '_') +
          '-' +
          formatDateForFilename(normalizeBackendDate(execution.created_at))
        await experiment.downloadExcel(filename, onlySolution, onlyInstance)

        return pickDownloadReturnValue(experiment, onlySolution, onlyInstance)
      } else {
        throw new Error('Error loading instance')
      }
    } else {
      throw new Error('Error loading execution')
    }
  }

  async createExecution(execution: any, queryParams: string = '') {
    let instance
    // If instance already exists use it, otherwise create a new one
    if (execution.instance.id) {
      instance = execution.instance
    } else {
      const instanceRepository = new InstanceRepository()
      instance = await instanceRepository.createInstance(execution)
    }

    if (instance) {
      const json = {
        name: execution.name,
        description: execution.description ? execution.description : '',
        config: execution.config,
        schema: useGeneralStore().getSchemaName,
        instance_id: instance.id,
      }

      const response = await client.post(`/execution/${queryParams}`, json, {
        'Content-Type': 'application/json',
      })
      if (response.status === 201) {
        const execution = response.content
        return execution
      } else {
        throw new Error(
          getApiErrorMessageFromContent(response.content, 'Error creating execution'),
        )
      }
    } else {
      throw new Error('Error creating instance')
    }
  }

  /**
   * Where an execution stands (`GET /execution/<id>/status/`, which asks the orchestrator while it
   * is queued or running): its state, or null when the backend could not say.
   */
  async getExecutionStatus(executionId: string): Promise<number | null> {
    const response = await client.get(`/execution/${executionId}/status/`)
    const state = response.status === 200 ? response.content?.state : null
    return typeof state === 'number' ? state : null
  }

  async uploadSolutionData(executionId: string, solutionData: any) {
    return this.updateExecution(executionId, { data: solutionData })
  }

  /**
   * Updates an execution (`PUT`, on the `put_detail` endpoint of the DAG): its solution (`data`)
   * and, with `instance_id`, the instance it points at.
   */
  async updateExecution(
    executionId: string,
    changes: { data?: any; instance_id?: string },
  ) {
    const endpoint = executionEndpoint('put_detail', executionId)
    const response = await client.put(endpoint.path, changes, {}, endpoint.isExternal)
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        getApiErrorMessageFromContent(response.content, 'Error updating the execution'),
      )
    }
    return response.content
  }

  /**
   * Runs the model again on an execution, with its instance and `config`
   * (`POST /execution/{id}/relaunch/`). `schema` is the DAG of the execution, which a deployment
   * closed to the DAGs of each user asks for.
   */
  async relaunchExecution(executionId: string, config: any, schema: string): Promise<void> {
    const response = await client.post(
      `/execution/${executionId}/relaunch/`,
      { config: config ?? {}, schema },
      {},
      false,
    )
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        getApiErrorMessageFromContent(response.content, 'Error relaunching the execution'),
      )
    }
  }

  async deleteExecution(id: string) {
    const endpoint = executionEndpoint('delete_detail', id)
    const response = await client.remove(endpoint.path, {}, endpoint.isExternal)
    return response.status === 200
  }

  /**
   * Creates a historical KPIs execution instance (POST /external/historical-kpis/).
   * Returns the new execution id.
   */
  async createHistoricalKpisExecution(
    startDate: string,
    endDate: string,
  ): Promise<string> {
    const response = await client.post(
      `/historical-kpis/`,
      { start_date: startDate, end_date: endDate },
      {},
      true,
    )
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        getMessageFromResponseContentOrNull(response.content) ??
          'Error creating historical KPIs execution',
      )
    }
    const content = response.content as Record<string, unknown> | undefined
    const id = content?.id_execution ?? content?.execution_id ?? content?.id
    if (id == null || id === '') {
      throw new Error('No execution id in historical KPIs response')
    }
    return String(id)
  }

  /**
   * Returns the DAG (`schema`) an execution was created with, read from its details.
   */
  async getExecutionSchema(executionId: string): Promise<string> {
    const response = await getFrom(executionEndpoint('get_detail', executionId))
    const schema = response.status === 200 ? response.content?.schema : null
    if (!schema) {
      throw new Error('Error getting the schema of the execution')
    }
    return schema
  }

  /**
   * Starts the Cornflow data-check KPIs pipeline for an execution. `schema` is the DAG
   * of the execution: a deployment closed to the DAGs of each user rejects the request
   * without it.
   */
  async startDataCheckKpisForExecution(
    executionId: string,
    schema: string,
  ): Promise<void> {
    const response = await client.post(
      `/data-check-kpis/execution/${executionId}/`,
      { schema },
      {},
      false,
    )
    if (response.status < 200 || response.status >= 300) {
      throw new Error('Error starting data-check KPIs for execution')
    }
  }
}
