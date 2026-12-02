/**
 * The UAT file: what each app gives the suite to test its deployment with. It is the only thing
 * the suite cannot find out by itself, because it depends on each app's model.
 *
 * `tests/e2e/uat.json` of the app (or the file `E2E_UAT_FILE` names):
 *
 *   {
 *     "mode": "shared",
 *     "schemas": {
 *       "<dag>": {
 *         "config": { "solver": "...", "timeLimit": 60 },
 *         "datasets": {
 *           "valid": "data/valid.json",
 *           "withErrors": "data/with_errors.json",
 *           "withWarnings": "data/with_warnings.json"
 *         },
 *         "solution": "data/solution.json",
 *         "infeasible": { "dataset": "valid", "config": { "solver": "..." } },
 *         "failingSolver": { "dataset": "valid", "config": { "solver": "..." } },
 *         "premium": {
 *           "etl": { "files": ["data/plan.xlsx"], "preEtlParams": { "week": "2026-W48" } },
 *           "aiChat": { "question": "..." }
 *         }
 *       }
 *     }
 *   }
 *
 * - `mode`: `shared` on an environment others use (a pre): the suite only touches what it creates
 *   and deletes it at the end. `disposable` on one that is thrown away: it also tests what changes
 *   or deletes data, and creates a user per role.
 * - `config`: the execution config every case of the schema runs with.
 * - `datasets`: instance data (JSON) that the checks find nothing in, that has errors, and that has
 *   warnings only. Paths are relative to the UAT file. A kind left out is not tested, and the
 *   coverage report says so.
 * - `solution` (optional): a solution of the `valid` dataset, as the DAG returns it (the `data` of
 *   the execution). The tests that need an execution already solved save it to one in a moment
 *   instead of solving (see harness/executions.ts); without it, they solve for real.
 * - `infeasible` and `failingSolver` (optional): a dataset and the config to add to `config` for an
 *   execution that ends with no solution, and for one whose solver fails.
 * - `premium` (optional): what the premium modules of cornflow-ui-enterprise need to be tested
 *   with, where the app has them on (harness/premium.ts):
 *   - `etl.files`: the files a user loads to create an execution through the client's ETL, relative
 *     to the UAT file (any kind: Excel, CSV, zip…). Left out, loading files is not tested.
 *   - `etl.preEtlParams`: the values the user gives the load filters before loading (texts,
 *     numbers, true or false, or lists of them), by key.
 *   - `aiChat.question`: a question the AI assistant answers. Each run asks it, a call to its model
 *     that costs, so the assistant is asked only when it is given; its conversation is deleted at
 *     the end.
 *
 * The credentials are never in the file: `E2E_USER` and `E2E_PASSWORD` (an admin in `disposable`).
 */
import fs from 'node:fs'
import path from 'node:path'

export type Mode = 'shared' | 'disposable'

export const DATASET_KINDS = ['valid', 'withErrors', 'withWarnings'] as const
export type DatasetKind = (typeof DATASET_KINDS)[number]

/** A dataset of the schema run with more config: an execution that has to end a given way. */
export interface ExecutionCase {
  dataset: DatasetKind
  config: Record<string, unknown>
}

export interface SchemaData {
  config: Record<string, unknown>
  /** Absolute paths of the datasets the app gave. */
  datasets: Partial<Record<DatasetKind, string>>
  /** Absolute path of a solution of the `valid` dataset, if the app gave one. */
  solution?: string
  infeasible?: ExecutionCase
  failingSolver?: ExecutionCase
  /** What the premium modules are tested with; empty when the app gave nothing for them. */
  premium: PremiumData
}

/** A value of a load filter, as the user gives it. */
export type FilterValue =
  | string
  | number
  | boolean
  | (string | number | boolean)[]

export interface PremiumData {
  etl?: {
    /** Absolute paths of the files to load; empty when only loading from the database is tested. */
    files: string[]
    preEtlParams: Record<string, FilterValue>
  }
  aiChat?: { question: string }
}

export interface Uat {
  /** Absolute path of the UAT file. */
  file: string
  mode: Mode
  schemas: Record<string, SchemaData>
}

const MODES: Mode[] = ['shared', 'disposable']
const CASES = ['infeasible', 'failingSolver'] as const

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Reads and checks the UAT file. Throws one error listing every problem found, so that a run
 * that cannot test the deployment says why before it starts.
 */
export function loadUat(file: string): Uat {
  if (!fs.existsSync(file)) {
    throw new Error(
      `[cornflow-e2e] No UAT file at ${file}. Each app gives the suite its test data in ` +
        'tests/e2e/uat.json (or the file E2E_UAT_FILE names); see tests/e2e/README.md.',
    )
  }
  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch (error) {
    throw new Error(
      `[cornflow-e2e] ${file} is not valid JSON: ${(error as Error).message}`,
    )
  }

  const problems: string[] = []
  const dir = path.dirname(file)
  const uat: Uat = { file, mode: 'shared', schemas: {} }

  if (!isObject(raw)) {
    problems.push('it has to be an object with "mode" and "schemas"')
  } else {
    if (MODES.includes(raw.mode as Mode)) uat.mode = raw.mode as Mode
    else
      problems.push(
        `"mode" has to be one of ${MODES.map((m) => `"${m}"`).join(', ')}`,
      )

    if (!isObject(raw.schemas) || !Object.keys(raw.schemas).length) {
      problems.push('"schemas" has to name at least one schema (DAG)')
    } else {
      for (const [schema, value] of Object.entries(raw.schemas)) {
        const at = `schemas.${schema}`
        if (!isObject(value)) {
          problems.push(`${at} has to be an object`)
          continue
        }
        const data: SchemaData = { config: {}, datasets: {}, premium: {} }
        if (isObject(value.config)) data.config = value.config
        else
          problems.push(
            `${at}.config has to be the execution config (an object)`,
          )

        if (!isObject(value.datasets)) {
          problems.push(`${at}.datasets has to be an object of dataset paths`)
        } else {
          for (const [kind, relative] of Object.entries(value.datasets)) {
            if (!DATASET_KINDS.includes(kind as DatasetKind)) {
              problems.push(
                `${at}.datasets.${kind} is not one of ${DATASET_KINDS.join(', ')}`,
              )
              continue
            }
            if (typeof relative !== 'string') {
              problems.push(`${at}.datasets.${kind} has to be a path`)
              continue
            }
            const absolute = path.resolve(dir, relative)
            const problem = datasetProblem(absolute)
            if (problem)
              problems.push(`${at}.datasets.${kind} (${relative}) ${problem}`)
            else data.datasets[kind as DatasetKind] = absolute
          }
        }

        if (value.solution !== undefined) {
          if (typeof value.solution !== 'string') {
            problems.push(`${at}.solution has to be a path`)
          } else {
            const absolute = path.resolve(dir, value.solution)
            const problem = datasetProblem(absolute)
            if (problem)
              problems.push(`${at}.solution (${value.solution}) ${problem}`)
            else if (!isObject(value.datasets) || !('valid' in value.datasets))
              problems.push(
                `${at}.solution is a solution of the valid dataset, which is not given`,
              )
            else data.solution = absolute
          }
        }

        for (const name of CASES) {
          const item = value[name]
          if (item === undefined) continue
          if (
            !isObject(item) ||
            !DATASET_KINDS.includes(item.dataset as DatasetKind) ||
            !isObject(item.config)
          ) {
            problems.push(
              `${at}.${name} has to be { "dataset": one of ${DATASET_KINDS.join(', ')}, "config": {…} }`,
            )
          } else if (
            !((item.dataset as DatasetKind) in (value.datasets as object))
          ) {
            problems.push(
              `${at}.${name} uses the dataset "${item.dataset}", which is not given`,
            )
          } else {
            data[name] = {
              dataset: item.dataset as DatasetKind,
              config: item.config,
            }
          }
        }

        if (value.premium !== undefined)
          data.premium = readPremium(
            value.premium,
            `${at}.premium`,
            dir,
            problems,
          )
        uat.schemas[schema] = data
      }
    }
  }

  if (problems.length) {
    throw new Error(
      `[cornflow-e2e] The UAT file ${file} is not right:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    )
  }
  return uat
}

const isScalar = (value: unknown): value is string | number | boolean =>
  ['string', 'number', 'boolean'].includes(typeof value)

/** The `premium` section of a schema, adding to `problems` what is wrong in it. */
function readPremium(
  value: unknown,
  at: string,
  dir: string,
  problems: string[],
): PremiumData {
  const premium: PremiumData = {}
  if (!isObject(value)) {
    problems.push(`${at} has to be an object`)
    return premium
  }

  const { etl, aiChat } = value
  if (etl !== undefined) {
    if (!isObject(etl)) {
      problems.push(`${at}.etl has to be { "files": […], "preEtlParams": {…} }`)
    } else {
      // Empty, or left out, when only loading from the database is tested.
      const files: string[] = []
      const listed: unknown = etl.files ?? []
      if (
        !Array.isArray(listed) ||
        listed.some((relative) => typeof relative !== 'string')
      ) {
        problems.push(`${at}.etl.files has to be a list of paths`)
      } else {
        for (const relative of listed as string[]) {
          const absolute = path.resolve(dir, relative)
          if (!fs.existsSync(absolute))
            problems.push(`${at}.etl.files (${relative}) does not exist`)
          else files.push(absolute)
        }
      }

      const preEtlParams: Record<string, FilterValue> = {}
      if (etl.preEtlParams !== undefined && !isObject(etl.preEtlParams)) {
        problems.push(
          `${at}.etl.preEtlParams has to be an object of values by key`,
        )
      } else {
        for (const [key, param] of Object.entries(etl.preEtlParams ?? {})) {
          if (
            isScalar(param) ||
            (Array.isArray(param) && param.every(isScalar))
          )
            preEtlParams[key] = param
          else
            problems.push(
              `${at}.etl.preEtlParams.${key} has to be a text, a number, true or false, or a list of them`,
            )
        }
      }
      premium.etl = { files, preEtlParams }
    }
  }

  if (aiChat !== undefined) {
    if (
      !isObject(aiChat) ||
      typeof aiChat.question !== 'string' ||
      !aiChat.question.trim()
    )
      problems.push(`${at}.aiChat has to be { "question": "…" }`)
    else premium.aiChat = { question: aiChat.question }
  }
  return premium
}

/** Why a dataset file cannot be used, or nothing when it can. */
function datasetProblem(file: string): string | null {
  if (!fs.existsSync(file)) return 'does not exist'
  try {
    return isObject(JSON.parse(fs.readFileSync(file, 'utf-8')))
      ? null
      : 'is not a JSON object'
  } catch {
    return 'is not valid JSON'
  }
}

/** The solution the app gave for the valid dataset of the schema, or null. */
export function readSolution(
  uat: Uat,
  schema: string,
): Record<string, unknown> | null {
  const file = uat.schemas[schema]?.solution
  return file ? JSON.parse(fs.readFileSync(file, 'utf-8')) : null
}

/** The data of a dataset of the schema, or null when the app did not give that kind. */
export function readDataset(
  uat: Uat,
  schema: string,
  kind: DatasetKind,
): Record<string, unknown> | null {
  const file = uat.schemas[schema]?.datasets[kind]
  return file ? JSON.parse(fs.readFileSync(file, 'utf-8')) : null
}
