/**
 * The Cornflow API as the end-to-end suite uses it: to sign in, to make the data a test needs
 * before it opens the interface, to wait for what Cornflow runs, and to clean up afterwards.
 *
 * Everything it creates is named `[e2e] <run id> <label>` and remembered, so `cleanup()` deletes
 * exactly what this run made: on a shared environment (a client's pre) the suite touches nothing
 * else, and two runs at the same time do not delete each other's data.
 *
 * It is plain `fetch`, with no Playwright and no import from `src`: the suite is copied into each
 * client's project, where the sources of core are not something Playwright can load.
 */
import { randomUUID } from 'node:crypto'
import { claimTotpCode } from './totp'

/** `length` random characters, 0-9 and a-f, from a cryptographically secure source (up to 32). */
export const randomHex = (length: number): string =>
  randomUUID().replace(/-/g, '').slice(0, length)

/** What every name the suite gives starts with. */
export const E2E_PREFIX = '[e2e]'

/** What the username of every user the suite creates starts with. */
export const E2E_USER_PREFIX = 'e2e_'

/** A role of the deployment, as `/roles/` lists it. */
export interface Role {
  id: number
  name: string
}

/** A role given to a user, as Cornflow lists them (`GET /user/role/`). */
export interface UserRole {
  user_id: number
  role_id: number
}

/** A user the suite created, with what it takes to sign in as it. */
export interface TestUser {
  id: number
  username: string
  password: string
  roleId: number
  /** The secret of its two-factor authentication, when it has it on. */
  totpSecret?: string
  /** Its one-time backup codes, when it turned two-factor authentication on here. */
  backupCodes?: string[]
  /**
   * The server asks every user to turn two-factor authentication on (Cornflow's `MFA_REQUIRED`),
   * and this one has not yet: it is asked on its first sign-in.
   */
  mfaPending?: boolean
  /** The server asks every user to turn two-factor authentication on (`MFA_REQUIRED`). */
  mfaRequired?: boolean
}

/** What a sign-in gives: the session, and the previous sign-in (Cornflow 1.4). */
export interface Session {
  id: number
  token: string
  refresh_token?: string
  last_login?: string | null
}

/**
 * A password for a user the suite creates: upper and lower case, digits and, as the only symbols,
 * `.` and `-` (a password that ends up in a connection URI breaks with others). As Cornflow's
 * policy asks: 22 characters, no run of six digits, and nothing of the user's name (the suite's
 * users are `e2e_…`). Its fixed `P`, `w`, `7`, `.` and `-` give it every kind of character the
 * policy asks for, whatever the random parts turn out to be.
 */
export function newPassword(): string {
  // A digit after five is turned into a letter: a run of six digits is not allowed.
  const random = () => randomHex(8).replace(/(\d{5})\d/g, '$1k')
  let password = ''
  do password = `Pw.${random()}-${random().toUpperCase()}q7`
  while (password.toLowerCase().includes('e2e'))
  return password
}

/**
 * Execution states as Cornflow reports them (`state` of an execution). The same values as
 * `ExecutionState` of `src/utils/executionStates.ts`, which the suite cannot import.
 */
export const ExecutionState = {
  Solved: 1,
  SolutionLoaded: 2,
  Running: 0,
  Queued: -7,
  Error: -1,
  Stopped: -2,
  NotStarted: -3,
  NotRun: -4,
  UnknownError: -5,
  FailedSaving: -6,
} as const

/**
 * What a DAG logs about a solution it found (`log` of the execution), in the codes every DAG
 * shares through cornflow-client: solved to optimality (`status_code` 1) with a solution
 * (`sol_code` 2). The interface shows it as the solution's state ("Optimal").
 */
export const SOLVED_LOG = {
  status: 'Optimal',
  status_code: 1,
  sol_code: 2,
} as const

/** Still to finish: queued or running. */
export function isExecutionActive(state: number): boolean {
  return state === ExecutionState.Running || state === ExecutionState.Queued
}

/** A new run id: when it started, and a few random characters in case two start together. */
export function newRunId(now: Date = new Date()): string {
  const stamp = now
    .toISOString()
    .slice(0, 16)
    .replace(/[-:]/g, '')
    .replace('T', '-')
  return `${stamp}-${randomHex(4)}`
}

/** `path` with `?schema=<schema>` when a DAG is given, as the premium modules send it. */
function withSchema(path: string, schema?: string): string {
  return schema ? `${path}?schema=${encodeURIComponent(schema)}` : path
}

/** The checks Cornflow stored for an instance or an execution: rows by check name. */
export type Checks = Record<string, Record<string, unknown>[]>

/** A JSON schema, or a part of one: only what the suite reads of it is typed. */
export interface JsonSchema {
  type?: string | string[]
  properties?: Record<string, JsonSchema>
  items?: JsonSchema
  required?: string[]
  minimum?: number
  maximum?: number
  [key: string]: unknown
}

export interface CornflowApiOptions {
  /** URL of the backend the interface talks to (`describe().backendUrl`). */
  backendUrl: string
  /**
   * Where Cornflow's routes start on that backend: `/cornflow` when the app has an external
   * backend in front of Cornflow (`hasExternalApp`), empty otherwise.
   */
  cornflowPath?: string
  /** The run whose data this client creates and cleans up. A new one if left out. */
  runId?: string
  /** How long to wait between two reads of something Cornflow is running. */
  pollMs?: number
}

export interface WaitOptions {
  /** How long to wait before giving up. */
  timeoutMs?: number
}

export class CornflowApiError extends Error {
  constructor(
    readonly method: string,
    readonly path: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    const detail =
      body && typeof body === 'object' && 'error' in body
        ? `: ${String(body.error)}`
        : ''
    super(`${method} ${path} answered ${status}${detail}`)
    this.name = 'CornflowApiError'
  }
}

/** The backend did not answer at all: down, or not at that address. */
export class BackendUnreachableError extends Error {
  constructor(
    readonly url: string,
    method: string,
    path: string,
    cause: unknown,
  ) {
    const reason =
      (cause as { cause?: { code?: string; message?: string } })?.cause?.code ??
      (cause as { cause?: { message?: string } })?.cause?.message ??
      (cause as Error)?.message ??
      String(cause)
    super(
      `[cornflow-e2e] Cannot reach the backend at ${url} (${method} ${path}: ${reason}). ` +
        'Check that it is up and that the address is right: the one the app talks to (its ' +
        'VITE_APP_BACKEND_URL or values.json), or E2E_BACKEND_URL when set.',
    )
    this.name = 'BackendUnreachableError'
  }
}

/** The executions and instances a user sees at a moment: what `adoptExecutions` compares with. */
export interface Seen {
  executions: Set<string>
  instances: Set<string>
}

/** A conversation of the user with the AI assistant, as its backend lists it. */
export interface ChatSession {
  id: string
  title: string
  /** The DAG it is about; null for none. */
  dag: string | null
  messageCount: number
}

/** Where the AI assistant's conversations are, among Cornflow's routes (cornflow-ui-enterprise). */
const CHAT_SESSIONS = '/enterprise/agent/sessions/'

/** The plan in force of a DAG on the client's backend: an execution. */
export interface LatestPlan {
  executionId: string
  /** Whether its data is the master data's now; null when the backend does not track it. */
  upToDate: boolean | null
}

export class CornflowApi {
  readonly runId: string
  private readonly baseUrl: string
  /** The backend's root, where the client's own routes (`/external/…`) are. */
  private readonly backendRoot: string
  private readonly pollMs: number
  private token: string | null = null
  /** The id of the user the calls are made as, when known (see `useToken`). */
  private userId: number | null = null
  private readonly instances = new Set<string>()
  private readonly executions = new Set<string>()
  private readonly users = new Set<number>()
  /** Conversations with the AI assistant to delete when cleaning up (see `adoptChats`). */
  private readonly chatIds = new Set<string>()

  constructor(private readonly options: CornflowApiOptions) {
    this.backendRoot = options.backendUrl.replace(/\/+$/, '')
    this.baseUrl = this.backendRoot + (options.cornflowPath ?? '')
    this.runId = options.runId ?? newRunId()
    this.pollMs = options.pollMs ?? 1000
  }

  /**
   * Another client on the same backend and run, signed in as another user: to do what this
   * client's user may not. It keeps its own list of what it creates.
   */
  async signedInAs(
    username: string,
    password: string,
    totpSecret?: string,
  ): Promise<CornflowApi> {
    const other = new CornflowApi({ ...this.options, runId: this.runId })
    await other.login(username, password, totpSecret)
    return other
  }

  /** The name the suite gives something it creates: `[e2e] <run id> <label>`. */
  name(label: string): string {
    return `${E2E_PREFIX} ${this.runId} ${label}`
  }

  /** The username the suite gives a user it creates: `e2e_<run id>_<label>`, as a username allows. */
  username(label: string): string {
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_')
    return `${E2E_USER_PREFIX}${this.runId.replace(/-/g, '_')}_${slug}`
  }

  /**
   * Signs in; the calls after it are made as that user. Returns its session. A user with
   * two-factor authentication on (Cornflow 1.4) needs its secret, `totpSecret`, to give the code.
   */
  async login(
    username: string,
    password: string,
    totpSecret?: string,
  ): Promise<Session> {
    type Answer = Partial<Session> & {
      mfa_required?: boolean
      mfa_setup_required?: boolean
    }
    let content = await this.request<Answer>('POST', '/login/', {
      username,
      password,
    })
    if (content.mfa_required) {
      if (!totpSecret) {
        throw new Error(
          `[cornflow-e2e] "${username}" has two-factor authentication on, and the suite has ` +
            'no secret to make its codes. For E2E_USER, set E2E_TOTP_SECRET to the secret of ' +
            'its authenticator (the one its QR code holds).',
        )
      }
      content = await this.request<Answer>('POST', '/login/', {
        username,
        password,
        totp_code: await claimTotpCode(totpSecret, username),
      })
    }
    if (content.mfa_setup_required || !content.token) {
      throw new Error(
        `[cornflow-e2e] "${username}" has to turn two-factor authentication on before it can ` +
          'sign in: the server requires it. For E2E_USER, sign in once in the app, turn it on, ' +
          'and give the suite its secret in E2E_TOTP_SECRET.',
      )
    }
    this.token = content.token
    this.userId = content.id ?? null
    return content as Session
  }

  /**
   * Turns two-factor authentication on for the user of `token` (a session, or the temporary token
   * of a sign-up or sign-in that asks for it). Returns its secret and its one-time backup codes.
   * Its first code is taken for `username`, as each of its sign-ins after, so none of them is given
   * that code again (Cornflow turns down a code used twice).
   */
  async enableMfa(
    token: string,
    username: string,
  ): Promise<{ secret: string; backupCodes: string[] }> {
    const { secret } = await this.request<{ secret: string }>(
      'POST',
      '/mfa/setup/',
      {},
      [],
      token,
    )
    const { backup_codes } = await this.request<{ backup_codes: string[] }>(
      'POST',
      '/mfa/verify/',
      { totp_code: await claimTotpCode(secret, username) },
      [],
      token,
    )
    return { secret, backupCodes: backup_codes }
  }

  /** A user as Cornflow describes it: whether it has two-factor authentication on, is locked… */
  async user(id: number): Promise<Record<string, unknown>> {
    return this.request('GET', `/user/${id}/`)
  }

  /**
   * Sets the password of another user, as an admin does: Cornflow then asks that user to change
   * it at the next sign-in.
   */
  async setPassword(id: number, password: string): Promise<void> {
    await this.request('PUT', `/user/${id}/`, { password })
  }

  /**
   * Whether `refreshToken` still renews a session (`POST /token/refresh/`). When it does, it is
   * spent: Cornflow gives a new one in its place.
   */
  async renews(refreshToken: string): Promise<boolean> {
    const answer = await this.request<{ token?: string } | null>(
      'POST',
      '/token/refresh/',
      { refresh_token: refreshToken },
      [400, 401, 403],
      null,
    )
    return !!answer?.token
  }

  /**
   * Signs in as `user` with a wrong password until Cornflow locks the account (1.4: after
   * `LOGIN_MAX_ATTEMPTS` failures in a row, 10 at most), waiting a minute when the limit of
   * sign-ins stops it. Cornflow answers a wrong password the same, locked or not (it tells only
   * who gives the right one), so after each try this client, an admin, looks at the user. Returns
   * whether it got locked: never on a backend that does not lock accounts. Only for a user the
   * test creates.
   */
  async lockOut(user: { id: number; username: string }): Promise<boolean> {
    for (let attempt = 0; attempt < 10; ) {
      try {
        await this.request(
          'POST',
          '/login/',
          { username: user.username, password: 'Not.the-password-1' },
          [],
          null,
        )
        return false
      } catch (error) {
        if (!(error instanceof CornflowApiError)) throw error
        if (error.status === 429) {
          await new Promise((resolve) => setTimeout(resolve, 61_000))
          continue
        }
        attempt++
      }
      if ((await this.user(user.id)).locked === true) return true
    }
    return false
  }

  /**
   * Acts as the user a token belongs to, such as the one a signed-in page holds, with that user's
   * id when it is known (the page keeps it as `userId`): `adoptExecutions` needs it.
   */
  useToken(token: string, userId?: number): void {
    this.token = token
    this.userId = userId ?? null
  }

  /** Creates an instance of `schema` with `data`. Returns its id. */
  async createInstance(args: {
    schema: string
    data: Record<string, unknown>
    label: string
  }): Promise<string> {
    const { id } = await this.request<{ id: string }>('POST', '/instance/', {
      name: this.name(args.label),
      schema: args.schema,
      data: args.data,
    })
    this.instances.add(id)
    return id
  }

  /**
   * Runs the checks of an instance, as the interface does before letting the user solve, and
   * returns what they found. Cornflow keeps them in the instance, not in an execution.
   */
  async checkInstance(
    instanceId: string,
    schema: string,
    config?: Record<string, unknown>,
    wait?: WaitOptions,
  ): Promise<Checks> {
    const body = config ? { schema, config } : { schema }
    const run = await this.request<{ id: string }>(
      'POST',
      `/data-check/instance/${instanceId}/`,
      body,
    )
    this.executions.add(run.id)
    await this.waitForExecution(run.id, wait)
    const instance = await this.request<{ checks?: Checks | null }>(
      'GET',
      `/instance/${instanceId}/data/`,
    )
    return instance.checks ?? {}
  }

  /**
   * Creates an execution of an instance with `config` and runs it, or, with `run: false`, only
   * creates it (state `NotRun`): enough for a test that needs it listed, with no solver involved.
   * Returns its id.
   */
  async createExecution(args: {
    instanceId: string
    schema: string
    config: Record<string, unknown>
    label: string
    run?: boolean
  }): Promise<string> {
    const query = args.run === false ? '?run=0' : ''
    const { id } = await this.request<{ id: string }>(
      'POST',
      `/execution/${query}`,
      {
        name: this.name(args.label),
        description: '',
        schema: args.schema,
        instance_id: args.instanceId,
        config: args.config,
      },
    )
    this.executions.add(id)
    return id
  }

  /**
   * The execution called `name` that the user made (through the interface, for instance), with
   * its instance; null when there is none. The latest one if there are several (a retried test
   * makes it again). Both are deleted with the rest when this client cleans up.
   */
  async findExecution(
    name: string,
  ): Promise<{ id: string; instanceId: string } | null> {
    const executions = await this.request<
      { id: string; name?: string; instance_id: string; created_at?: string }[]
    >('GET', '/execution/')
    const found = executions
      .filter((execution) => execution.name === name)
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0]
    if (!found) return null
    this.executions.add(found.id)
    this.instances.add(found.instance_id)
    return { id: found.id, instanceId: found.instance_id }
  }

  /** The executions and instances the user sees now, to give `adoptExecutions` afterwards. */
  async seen(): Promise<Seen> {
    const [executions, instances] = await Promise.all([
      this.request<{ id: string }[]>('GET', '/execution/'),
      this.request<{ id: string }[]>('GET', '/instance/'),
    ])
    return {
      executions: new Set(executions.map(({ id }) => id)),
      instances: new Set(instances.map(({ id }) => id)),
    }
  }

  /**
   * Takes as this client's, to delete when it cleans up, the executions of its user that appeared
   * since `before`: those the app made by itself, as a recalculation does, whatever their name (a
   * recalculation of `[e2e] …` keeps it). Their instances too, when new. Returns them, the latest
   * first.
   *
   * Only this client's user's: an admin sees everyone's executions, and one someone else makes in
   * the meantime is not the test's. The suite runs one test at a time, so none is another test's.
   */
  async adoptExecutions(
    before: Seen,
  ): Promise<{ id: string; name: string; instanceId: string }[]> {
    if (this.userId === null) {
      throw new Error(
        "[cornflow-e2e] adoptExecutions needs the id of the client's user: sign in with login(), " +
          'or give useToken() the id with the token.',
      )
    }
    const executions = await this.request<
      {
        id: string
        name?: string
        instance_id: string
        user_id?: number
        created_at?: string
      }[]
    >('GET', '/execution/')
    const made = executions
      .filter(
        (execution) =>
          execution.user_id === this.userId &&
          !before.executions.has(execution.id),
      )
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    for (const execution of made) {
      this.executions.add(execution.id)
      if (!before.instances.has(execution.instance_id))
        this.instances.add(execution.instance_id)
    }
    return made.map((execution) => ({
      id: execution.id,
      name: execution.name ?? '',
      instanceId: execution.instance_id,
    }))
  }

  /**
   * The plan in force of a DAG on the client's backend (`GET /external/plan-latest/`); null when
   * there is none. Throws a `CornflowApiError` when the backend does not answer the route (any
   * status but 200 and 404), where the app turns the feature off. `schema` goes as the app sends
   * it: only when it works on several DAGs (see harness/premium.ts `externalSchema`).
   *
   * `upToDate` is what the backend says; the app shows it only with
   * `latestPlanConfig.enableUpToDateTracking`.
   */
  async latestPlan(schema?: string): Promise<LatestPlan | null> {
    const plan = await this.external<{
      execution_id?: string | null
      up_to_date?: boolean | null
    } | null>('GET', withSchema('/plan-latest/', schema), undefined, [404])
    if (!plan?.execution_id) return null
    return { executionId: plan.execution_id, upToDate: plan.up_to_date ?? null }
  }

  /**
   * Sets the plan in force of a DAG on the client's backend (`POST /external/plan-latest/`): to
   * put back the one there was after a test that changed it. There is no way to leave none.
   */
  async setLatestPlan(executionId: string, schema?: string): Promise<void> {
    await this.external('POST', withSchema('/plan-latest/', schema), {
      execution_id: executionId,
    })
  }

  /**
   * Whether the plan in force of a DAG is up to date with the master data, as the client's backend
   * says (`GET /external/check-up-to-date/`), and its message.
   */
  async checkUpToDate(
    schema?: string,
  ): Promise<{ upToDate: boolean; message: string | null }> {
    const answer = await this.external<{
      up_to_date?: boolean
      message?: string | null
    } | null>('GET', withSchema('/check-up-to-date/', schema))
    return {
      upToDate: answer?.up_to_date === true,
      message: answer?.message ?? null,
    }
  }

  /**
   * The user's conversations with the AI assistant (`GET /enterprise/agent/sessions/`, the routes
   * the assistant adds to Cornflow), about `dag` when given. Each user only has their own.
   */
  async chats(dag?: string): Promise<ChatSession[]> {
    const query = dag ? `?dag=${encodeURIComponent(dag)}` : ''
    const sessions = await this.request<
      {
        id: string
        title?: string
        dag?: string | null
        message_count?: number
      }[]
    >('GET', `${CHAT_SESSIONS}${query}`)
    return sessions.map((session) => ({
      id: session.id,
      title: session.title ?? '',
      dag: session.dag ?? null,
      messageCount: session.message_count ?? 0,
    }))
  }

  /** The ids of the user's conversations with the AI assistant now, for `adoptChats` afterwards. */
  async seenChats(): Promise<Set<string>> {
    return new Set((await this.chats()).map(({ id }) => id))
  }

  /**
   * Takes as this client's, to delete when it cleans up, the conversations with the AI assistant
   * that the user started since `before`: those a test had the page start. Returns them.
   */
  async adoptChats(before: Set<string>): Promise<ChatSession[]> {
    const started = (await this.chats()).filter(({ id }) => !before.has(id))
    for (const { id } of started) this.chatIds.add(id)
    return started
  }

  /** Deletes a conversation with the AI assistant. Gone already is fine. */
  async deleteChat(id: string): Promise<void> {
    await this.request(
      'DELETE',
      `${CHAT_SESSIONS}${encodeURIComponent(id)}/`,
      undefined,
      [404],
    )
    this.chatIds.delete(id)
  }

  /**
   * An execution as the user's list of executions has it: its name, state, config and the state
   * of its solution (`status_code` of its log; -3, as the interface takes it, without a log).
   * Null when it is not listed: deleted, or not the user's.
   */
  async execution(id: string): Promise<{
    name: string
    /** The DAG it runs on. */
    schema: string
    state: number
    config: Record<string, unknown>
    instanceId: string
    solutionStatus: number
    /** When it was made, as Cornflow gives it (UTC, without a zone). */
    createdAt: string
  } | null> {
    const executions = await this.request<
      {
        id: string
        name: string
        schema: string
        state: number
        config?: Record<string, unknown> | null
        instance_id: string
        log?: { status_code?: number } | null
        created_at: string
      }[]
    >('GET', '/execution/')
    const execution = executions.find((candidate) => candidate.id === id)
    if (!execution) return null
    return {
      name: execution.name,
      schema: execution.schema,
      state: execution.state,
      config: execution.config ?? {},
      instanceId: execution.instance_id,
      solutionStatus: execution.log?.status_code ?? -3,
      createdAt: execution.created_at,
    }
  }

  /** The state of an execution (`ExecutionState`). */
  async executionState(id: string): Promise<number> {
    const execution = await this.request<{ state: number }>(
      'GET',
      `/execution/${id}/`,
    )
    return execution.state
  }

  /** Waits until an execution is neither queued nor running, and returns how it ended. */
  async waitForExecution(
    id: string,
    { timeoutMs = 120_000 }: WaitOptions = {},
  ): Promise<number> {
    const giveUpAt = Date.now() + timeoutMs
    for (;;) {
      const state = await this.executionState(id)
      if (!isExecutionActive(state)) return state
      if (Date.now() > giveUpAt) {
        throw new Error(
          `Execution ${id} still running after ${timeoutMs} ms (state ${state})`,
        )
      }
      await new Promise((resolve) => setTimeout(resolve, this.pollMs))
    }
  }

  /**
   * Saves `data` as the solution of an execution, as the DAG does when it ends (`PUT /dag/<id>/`):
   * solved, with the log of a solution found (`SOLVED_LOG`) unless told otherwise. Only an admin
   * or the service user may; anyone else gets a 403.
   */
  async saveResults(
    id: string,
    data: Record<string, unknown>,
    {
      state = ExecutionState.Solved,
      log = SOLVED_LOG,
    }: { state?: number; log?: Record<string, unknown> } = {},
  ): Promise<void> {
    await this.request('PUT', `/dag/${id}/`, { data, state, log_json: log })
  }

  /**
   * Uploads `data` as the solution of an execution, as a user does from the interface instead of
   * solving (`PUT /execution/<id>/`). Cornflow keeps the execution's state.
   */
  async uploadSolution(
    id: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    await this.request('PUT', `/execution/${id}/`, { data })
  }

  /** The data of an instance and the checks Cornflow keeps with it (none until they run). */
  async instanceData(
    id: string,
  ): Promise<{ data: Record<string, unknown> | null; checks: Checks }> {
    const instance = await this.request<{
      data?: Record<string, unknown> | null
      checks?: Checks | null
    }>('GET', `/instance/${id}/data/`)
    return { data: instance.data ?? null, checks: instance.checks ?? {} }
  }

  /** The JSON schema of the input data of a DAG, as Cornflow has it (`GET /schema/<dag>/`). */
  async instanceSchema(dag: string): Promise<JsonSchema> {
    return (await this.schemas(dag)).instance ?? {}
  }

  /** The JSON schema of the solution of a DAG, as Cornflow has it (`GET /schema/<dag>/`). */
  async solutionSchema(dag: string): Promise<JsonSchema> {
    return (await this.schemas(dag)).solution ?? {}
  }

  /** The JSON schema of the checks of the instance of a DAG (`instance_checks`). */
  async instanceChecksSchema(dag: string): Promise<JsonSchema> {
    return (await this.schemas(dag)).instance_checks ?? {}
  }

  /**
   * The JSON schema of the config of an execution of a DAG (`config`): what the app takes the
   * DAG's solvers and config fields from.
   */
  async configSchema(dag: string): Promise<JsonSchema> {
    return (await this.schemas(dag)).config ?? {}
  }

  private schemas(dag: string): Promise<{
    instance?: JsonSchema
    solution?: JsonSchema
    instance_checks?: JsonSchema
    config?: JsonSchema
  }> {
    return this.request('GET', `/schema/${dag}/`)
  }

  /** The solution of an execution and the checks of that solution. */
  async executionData(
    id: string,
  ): Promise<{ data: Record<string, unknown> | null; checks: Checks }> {
    const execution = await this.request<{
      data?: Record<string, unknown> | null
      checks?: Checks | null
    }>('GET', `/execution/${id}/data/`)
    return { data: execution.data ?? null, checks: execution.checks ?? {} }
  }

  /** Deletes an execution. Gone already is fine. */
  async deleteExecution(id: string): Promise<void> {
    await this.request('DELETE', `/execution/${id}/`, undefined, [404])
    this.executions.delete(id)
  }

  /** Deletes an instance, and with it, in Cornflow, its executions. Gone already is fine. */
  async deleteInstance(id: string): Promise<void> {
    await this.request('DELETE', `/instance/${id}/`, undefined, [404])
    this.instances.delete(id)
  }

  /** The DAGs this client's user may work on (`GET /schema/`). */
  async schemaNames(): Promise<string[]> {
    const listed = await this.request<{ name: string }[]>('GET', '/schema/')
    return listed.map((schema) => schema.name)
  }

  /** How Cornflow is, and its version (`GET /health/`). */
  async health(): Promise<{
    cornflow_status?: string
    airflow_status?: string
    cornflow_version?: string
  }> {
    return this.request('GET', '/health/')
  }

  /** The libraries Cornflow uses, with their licences (`GET /licences/`). */
  async licences(): Promise<{ library: string; license: string }[]> {
    return this.request('GET', '/licences/')
  }

  /** The roles of the deployment: Cornflow's own and any the deployment added. */
  async roles(): Promise<Role[]> {
    return this.request<Role[]>('GET', '/roles/')
  }

  /**
   * The role for a user a test creates when what it tests is not the role: `planner`, or else the
   * first one a person signs in with (not Cornflow's placeholder, nor airflow's).
   */
  async roleForTestUsers(): Promise<Role> {
    const roles = (await this.roles()).filter(
      (role) => !['dummy', 'service'].includes(role.name),
    )
    return roles.find((role) => role.name === 'planner') ?? roles[0]
  }

  /**
   * Creates a user that has the role `roleId` and no other, for the tests that act as that role.
   * Only for a disposable deployment: it takes an admin, and sign-up being on (Cornflow's default).
   * Cornflow gives every new user its default role, which is taken away when it is not `roleId`.
   */
  async createUser(args: {
    roleId: number
    label: string
    /** Turns two-factor authentication on for it, though the server does not ask it. */
    mfa?: boolean
    /** Where the server asks for it, leaves it for the user's first sign-in. */
    leaveMfaPending?: boolean
  }): Promise<TestUser> {
    // A few random characters at the end: a test or set-up retried makes its user again, while the
    // one of the attempt that failed is still there until the clean-up.
    const username = `${this.username(args.label)}_${randomHex(4)}`
    const password = newPassword()
    const created = await this.request<{
      id: number
      token?: string
      mfa_setup_required?: boolean
    }>('POST', '/signup/', {
      username,
      email: `${username}@example.com`,
      password,
    })
    const id = created.id
    this.users.add(id)
    // Where the server requires two-factor authentication (Cornflow 1.4's MFA_REQUIRED), the new
    // user cannot sign in until it turns it on: the suite does it with the sign-up's token.
    const mfaPending = !!created.mfa_setup_required && !!args.leaveMfaPending
    const mfa =
      !mfaPending && created.token && (created.mfa_setup_required || args.mfa)
        ? await this.enableMfa(created.token, username)
        : null

    const assignments = await this.request<UserRole[]>('GET', '/user/role/')
    const current = assignments
      .filter((assignment) => assignment.user_id === id)
      .map((assignment) => assignment.role_id)
    if (!current.includes(args.roleId)) {
      await this.request('POST', '/user/role/', {
        user_id: id,
        role_id: args.roleId,
      })
    }
    for (const roleId of current.filter((role) => role !== args.roleId)) {
      await this.request('DELETE', `/user/role/${id}/${roleId}/`)
    }
    return {
      id,
      username,
      password,
      roleId: args.roleId,
      ...(mfa ? { totpSecret: mfa.secret, backupCodes: mfa.backupCodes } : {}),
      ...(mfaPending ? { mfaPending } : {}),
      ...(created.mfa_setup_required ? { mfaRequired: true } : {}),
    }
  }

  /** The users of the deployment, as an admin sees them (`GET /user/`). */
  async listUsers(): Promise<{ id: number; username: string }[]> {
    return this.request('GET', '/user/')
  }

  /** Which user has which role (`GET /user/role/`). Only an admin sees them. */
  async userRoles(): Promise<UserRole[]> {
    return this.request('GET', '/user/role/')
  }

  /**
   * Deletes a user. Gone already is fine. Cornflow 1.4 does not delete a user that has two-factor
   * authentication on (it leaves its backup codes, which keep the user): when it says so (400),
   * the user's two-factor authentication is reset first, and the user deleted again.
   */
  async deleteUser(id: number): Promise<void> {
    const remove = () =>
      this.request('DELETE', `/user/${id}/`, undefined, [404])
    try {
      await remove()
    } catch (error) {
      if (!(error instanceof CornflowApiError) || error.status !== 400)
        throw error
      const reset = await this.request('DELETE', `/user/${id}/mfa/`).then(
        () => true,
        () => false,
      )
      if (!reset) throw error
      await remove()
    }
    this.users.delete(id)
  }

  /**
   * Deletes whatever carries this run's id, whoever created it and whether or not this client
   * remembers it: the executions and instances named `[e2e] <run id> …`, and the users and the
   * roles named `e2e_<run id>_…`. It is how a run cleans up at the end, after tests that may have
   * stopped half-way. Users and roles are only changed by an admin; for anyone else there are none
   * to delete. One that cannot be deleted does not stop the rest: they are all tried, and then it
   * throws listing those left.
   */
  async sweepRun(): Promise<{
    executions: number
    instances: number
    users: number
    roles: number
  }> {
    const namePrefix = this.name('')
    const userPrefix = this.username('')
    const named = (items: { id: string; name?: string }[]) =>
      items.filter((item) => item.name?.startsWith(namePrefix))
    const failures: string[] = []
    const remove = async (
      what: string,
      id: string | number,
      deleting: () => Promise<unknown>,
    ) => {
      try {
        await deleting()
      } catch (error) {
        failures.push(`${what} ${id}: ${(error as Error).message}`)
      }
    }

    const executions = named(
      await this.request<{ id: string; name?: string }[]>('GET', '/execution/'),
    )
    for (const { id } of executions)
      await remove('execution', id, () => this.deleteExecution(id))

    const instances = named(
      await this.request<{ id: string; name?: string }[]>('GET', '/instance/'),
    )
    for (const { id } of instances)
      await remove('instance', id, () => this.deleteInstance(id))

    const allUsers = await this.request<
      { id: number; username?: string }[] | null
    >('GET', '/user/', undefined, [403])
    const users = (Array.isArray(allUsers) ? allUsers : []).filter((user) =>
      user.username?.startsWith(userPrefix),
    )
    for (const { id } of users)
      await remove('user', id, () => this.deleteUser(id))

    const allRoles = await this.request<{ id: number; name?: string }[] | null>(
      'GET',
      '/roles/',
      undefined,
      [403],
    )
    const roles = (Array.isArray(allRoles) ? allRoles : []).filter((role) =>
      role.name?.startsWith(userPrefix),
    )
    // Cornflow 1.3 cannot delete roles (501): the suite does not create any it cannot delete.
    for (const { id } of roles)
      await remove('role', id, () =>
        this.request('DELETE', `/roles/${id}/`, undefined, [403, 404, 501]),
      )

    if (failures.length) {
      throw new Error(
        `[cornflow-e2e] Could not clean up all of run ${this.runId}; left on the backend:\n` +
          failures.join('\n'),
      )
    }
    return {
      executions: executions.length,
      instances: instances.length,
      users: users.length,
      roles: roles.length,
    }
  }

  /**
   * Deletes everything this run created: its conversations with the AI assistant, its executions,
   * its instances and then its users. Goes on after a failure so that one leftover does not keep
   * the rest, and reports them all at the end.
   */
  async cleanup(): Promise<void> {
    const failures: string[] = []
    const remove = async (
      what: string,
      id: string,
      deleting: (id: string) => Promise<void>,
    ) => {
      try {
        await deleting(id)
      } catch (error) {
        failures.push(`${what} ${id}: ${(error as Error).message}`)
      }
    }
    for (const id of [...this.chatIds])
      await remove('conversation', id, (i) => this.deleteChat(i))
    for (const id of [...this.executions])
      await remove('execution', id, (i) => this.deleteExecution(i))
    for (const id of [...this.instances])
      await remove('instance', id, (i) => this.deleteInstance(i))
    for (const id of [...this.users])
      await remove('user', String(id), () => this.deleteUser(id))
    if (failures.length) {
      throw new Error(
        `Could not clean up after run ${this.runId}:\n${failures.join('\n')}`,
      )
    }
  }

  /** A call to Cornflow, as this client's user. */
  private request<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    allowedStatuses: number[] = [],
    token: string | null = this.token,
  ): Promise<T> {
    return this.send(this.baseUrl, method, path, body, allowedStatuses, token)
  }

  /**
   * A call to the client's own backend in front of Cornflow (`<backend>/external/…`), as the app
   * makes it: with the user's Cornflow session, whether or not Cornflow is behind `/cornflow`.
   */
  private external<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    allowedStatuses: number[] = [],
  ): Promise<T> {
    return this.send(
      this.backendRoot,
      method,
      `/external${path}`,
      body,
      allowedStatuses,
      this.token,
    )
  }

  private async send<T>(
    base: string,
    method: string,
    path: string,
    body: unknown,
    allowedStatuses: number[],
    token: string | null,
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = `Bearer ${token}`

    let response: Response
    try {
      response = await fetch(base + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch (error) {
      throw new BackendUnreachableError(base, method, path, error)
    }
    const text = await response.text()
    let content: unknown = text
    try {
      content = text ? JSON.parse(text) : null
    } catch {
      // Not JSON (an HTML error page, for instance): kept as text for the error message.
    }
    if (!response.ok && !allowedStatuses.includes(response.status)) {
      throw new CornflowApiError(method, path, response.status, content)
    }
    return content as T
  }
}
