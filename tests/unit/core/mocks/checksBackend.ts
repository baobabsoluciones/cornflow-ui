/**
 * A stand-in for the HTTP layer the data checks of a new execution go through: instances that are
 * created, updated and deleted, check runs that are queued, run and finish, and what they found.
 *
 *   vi.mock('@cornflow-ui/core/api/Api', async () => (await import('.../mocks/checksBackend')).apiModule)
 *
 * `backend.find` says what the checks find in some data. `backend.hold()` leaves the runs queued
 * until `backend.finish()`; `backend.defer(part)` keeps the answers of the requests whose URL has
 * `part` until the function it returns is called.
 */
import { vi } from 'vitest'

interface Run {
  id: string
  instanceId: string
  state: number
  found: Record<string, unknown>
}

interface Call {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  url: string
  body?: any
}

const SOLVED = 1
const RUNNING = 0
const QUEUED = -7

function createBackend() {
  const state = {
    calls: [] as Call[],
    /** The instances there are, by id: their data and what the last finished run found. */
    instances: new Map<string, { data: any; name?: string; checks: Record<string, unknown> }>(),
    /** Ids of the instances that were deleted. */
    deleted: [] as string[],
    runs: [] as Run[],
    /** What the checks find in some data. */
    find: (_data: any): Record<string, unknown> => ({}),
    /** New runs stay queued until `finish`. */
    held: false,
    /** Status of the answers to creating an instance and to starting the checks. */
    createStatus: 201,
    startStatus: 201,
    /** The state a run ends in. */
    endState: SOLVED,
    deferred: [] as { part: string; waiting: Array<() => void> }[],
    created: 0,
  }

  const api = Object.assign(state, {
    reset() {
      state.calls.length = 0
      state.instances.clear()
      state.deleted.length = 0
      state.runs.length = 0
      state.find = () => ({})
      state.held = false
      state.createStatus = 201
      state.startStatus = 201
      state.endState = SOLVED
      state.deferred.length = 0
      state.created = 0
    },
    /** The requests made with a method, as "METHOD url". */
    made(method?: Call['method']) {
      return state.calls.filter((call) => !method || call.method === method).map((call) => `${call.method} ${call.url}`)
    },
    hold() {
      state.held = true
    },
    /** A queued run starts running. */
    start(index = state.runs.length - 1) {
      state.runs[index].state = RUNNING
    },
    /** A run ends, and what it found is stored in its instance. */
    finish(index = state.runs.length - 1, endState = state.endState) {
      const run = state.runs[index]
      run.state = endState
      const instance = state.instances.get(run.instanceId)
      if (instance && endState === SOLVED) instance.checks = run.found
    },
    /** Keeps the answers of the requests whose URL has `part` until the returned function is called. */
    defer(part: string) {
      const entry = { part, waiting: [] as Array<() => void> }
      state.deferred.push(entry)
      return () => {
        state.deferred.splice(state.deferred.indexOf(entry), 1)
        entry.waiting.splice(0).forEach((release) => release())
      }
    },
  })

  async function answer(call: Call): Promise<{ status: number; content: any }> {
    state.calls.push(call)
    const { method, url, body } = call
    const respond = (): { status: number; content: any } => {
      const instance = /^\/instance\/([^/]+)\/$/.exec(url)
      if (method === 'POST' && url === '/instance/') {
        if (state.createStatus !== 201) return { status: state.createStatus, content: { error: 'The data is not valid' } }
        const id = `i${++state.created}`
        state.instances.set(id, { data: structuredClone(body.data), name: body.name, checks: {} })
        return { status: 201, content: { id, schema: body.schema } }
      }
      if (method === 'PUT' && instance) {
        const stored = state.instances.get(instance[1])
        if (!stored) return { status: 404, content: { error: 'Not found' } }
        stored.data = structuredClone(body.data)
        if (body.name) stored.name = body.name
        return { status: 200, content: { id: instance[1] } }
      }
      if (method === 'DELETE' && instance) {
        const existed = state.instances.delete(instance[1])
        if (existed) state.deleted.push(instance[1])
        return { status: existed ? 200 : 404, content: {} }
      }
      const check = /^\/data-check\/instance\/([^/]+)\/$/.exec(url)
      if (method === 'POST' && check) {
        const stored = state.instances.get(check[1])
        if (!stored) return { status: 404, content: { error: 'Not found' } }
        if (state.startStatus !== 201) return { status: state.startStatus, content: { error: 'The checks are not available' } }
        const run: Run = {
          id: `c${state.runs.length + 1}`,
          instanceId: check[1],
          state: QUEUED,
          found: state.find(structuredClone(stored.data)),
        }
        state.runs.push(run)
        if (!state.held) api.finish(state.runs.length - 1)
        return { status: 201, content: { id: run.id } }
      }
      const status = /^\/execution\/([^/]+)\/status\/$/.exec(url)
      if (method === 'GET' && status) {
        const run = state.runs.find((item) => item.id === status[1])
        return run ? { status: 200, content: { id: run.id, state: run.state } } : { status: 404, content: {} }
      }
      const data = /^\/instance\/([^/]+)\/data\/$/.exec(url)
      if (method === 'GET' && data) {
        const stored = state.instances.get(data[1])
        return stored
          ? { status: 200, content: { id: data[1], data: stored.data, checks: stored.checks } }
          : { status: 404, content: {} }
      }
      return { status: 404, content: {} }
    }
    const response = respond()
    const deferred = state.deferred.find((entry) => url.includes(entry.part))
    if (deferred) await new Promise<void>((resolve) => deferred.waiting.push(resolve))
    return response
  }

  const client = {
    get: vi.fn((url: string) => answer({ method: 'GET', url })),
    post: vi.fn((url: string, body: any) => answer({ method: 'POST', url, body })),
    put: vi.fn((url: string, body: any) => answer({ method: 'PUT', url, body })),
    remove: vi.fn((url: string) => answer({ method: 'DELETE', url })),
  }

  return { api, client }
}

const created = createBackend()

/** What the tests read and steer. */
export const backend = created.api

/** The module that stands for `@cornflow-ui/core/api/Api`. */
export const apiModule = {
  default: created.client,
  isEndedSession: () => false,
  isPasswordRotation: () => false,
}

export const CheckRunState = { SOLVED, RUNNING, QUEUED, ERROR: -1 }
