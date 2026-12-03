/**
 * replanning.ts — The `replanning` block of `GET /external/frontend-config/`.
 *
 * A DAG with `replanning.<dag>.exists: true` lets the user edit the tables of a loaded execution
 * and, on saving, choose what to do with the edits (save them, recalculate the KPIs or run the
 * model again) and whether to republish the execution or save the edits as a new one. The core
 * reads the block to know that the tables are editable and hands the edits over to the premium
 * module that runs the flow (`RecalculationController.replanExecutionEdits`). See the README,
 * "Editing and replanning an execution".
 *
 * ```json
 * { "replanning": { "planning_a": {
 *     "exists": true,
 *     "actions": ["none", "recalculate_kpis", "rerun"],
 *     "default_action": "recalculate_kpis",
 *     "solution_target": "instance",
 *     "republish": true } } }
 * ```
 */
import type { FrontendConfig } from '@cornflow-ui/core/utils/frontendConfig'
import { frontendConfigBlockOfDag } from '@cornflow-ui/core/utils/frontendConfigOperations'

/** Name of the block in `GET /external/frontend-config/`. */
export const REPLANNING_BLOCK = 'replanning'

/** What can be done with the edits, in the order they are offered. */
export const REPLANNING_ACTIONS = ['none', 'recalculate_kpis', 'rerun'] as const

/**
 * - `none`: save the edited data, without recalculating anything.
 * - `recalculate_kpis`: save it and run the DAG's checks and KPIs, without solving the model.
 * - `rerun`: save it and solve the model again.
 */
export type ReplanningAction = (typeof REPLANNING_ACTIONS)[number]

/**
 * Where the edited solution goes when the model runs again: in the solution of the execution
 * (`solution`), or in its instance, as tables with the same names (`instance`).
 */
export type ReplanningSolutionTarget = 'solution' | 'instance'

/** The block of one DAG, as the backend sends it. */
export interface ReplanningBlock {
  exists?: boolean
  actions?: unknown
  default_action?: unknown
  solution_target?: unknown
  republish?: unknown
}

/** The block of one DAG, ready to use. */
export interface ReplanningSettings {
  /** The actions the user's role has, in the order of `REPLANNING_ACTIONS`. Never empty. */
  actions: ReplanningAction[]
  /** The action picked when the dialog opens: one of `actions`. */
  defaultAction: ReplanningAction
  solutionTarget: ReplanningSolutionTarget
  /** Whether a published execution can be republished with the edits. */
  republish: boolean
}

export function isReplanningAction(value: unknown): value is ReplanningAction {
  return (REPLANNING_ACTIONS as readonly unknown[]).includes(value)
}

/**
 * The `replanning` settings of `schema`, or null when the DAG does not use the flow: no block,
 * `exists` not `true`, or no action the user may take. Unknown actions are left out; a
 * `default_action` outside `actions` falls back to the first action; `solution_target` is
 * `solution` unless it says `instance`; `republish` is on only when it is `true`.
 */
export function replanningSettingsOf(
  frontendConfig: FrontendConfig | null | undefined,
  schema: string,
): ReplanningSettings | null {
  const block = frontendConfigBlockOfDag<ReplanningBlock>(
    frontendConfig,
    REPLANNING_BLOCK,
    schema,
  )
  if (block?.exists !== true) return null
  const declared = Array.isArray(block.actions) ? block.actions : []
  const actions = REPLANNING_ACTIONS.filter((action) => declared.includes(action))
  if (actions.length === 0) return null
  return {
    actions,
    defaultAction:
      isReplanningAction(block.default_action) && actions.includes(block.default_action)
        ? block.default_action
        : actions[0],
    solutionTarget: block.solution_target === 'instance' ? 'instance' : 'solution',
    republish: block.republish === true,
  }
}
