/**
 * useExecutionEditing.ts — Whether the tables of a loaded execution can be edited, and what
 * saving the edits does.
 *
 * - `replanning`: the active DAG has the `replanning` block of the frontend config
 *   (`utils/replanning.ts`) and a premium module takes the edits
 *   (`RecalculationController.replanExecutionEdits`). Saving hands the edits over to it.
 * - `recalculation`: `enableSolutionRecalculation` of the app config. Saving relaunches the edits
 *   as a new execution with its KPIs recalculated (`runSolutionRecalculation`).
 * - `null`: the tables of an execution are read-only. They are on the DAGs the user's roles only
 *   read (`read_only_schemas` of `rolesConfig`).
 *
 * A DAG with the block always replans, whatever `enableSolutionRecalculation` says.
 */
import { computed, type ComputedRef } from 'vue'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import { useRecalculationController } from '@cornflow-ui/core/composables/section-view/useRecalculationController'
import { getAppParameters } from '@cornflow-ui/core/utils/appParameters'
import { useCanEditExecutions } from '@cornflow-ui/core/composables/useExecutionPermissions'
import {
  replanningSettingsOf,
  type ReplanningSettings,
} from '@cornflow-ui/core/utils/replanning'
import type { RecalculationController } from '@cornflow-ui/core/types/recalculation'

export type ExecutionEditingMode = 'replanning' | 'recalculation'

/** The editing mode, given the DAG's replanning settings, the module and the app config. */
export function executionEditingModeOf({
  replanning,
  canReplan,
  solutionRecalculation,
}: {
  replanning: ReplanningSettings | null
  canReplan: boolean
  solutionRecalculation: boolean
}): ExecutionEditingMode | null {
  if (replanning && canReplan) return 'replanning'
  if (solutionRecalculation) return 'recalculation'
  return null
}

export function useExecutionEditing(
  controller: RecalculationController = useRecalculationController(),
): {
  mode: ComputedRef<ExecutionEditingMode | null>
  replanning: ComputedRef<ReplanningSettings | null>
} {
  const general = useGeneralStore()
  const replanning = computed(() =>
    replanningSettingsOf(general.frontendConfig, general.getSchemaName),
  )
  const canEdit = useCanEditExecutions()
  const mode = computed(() =>
    canEdit.value
      ? executionEditingModeOf({
          replanning: replanning.value,
          canReplan: typeof controller.replanExecutionEdits === 'function',
          solutionRecalculation: getAppParameters()?.enableSolutionRecalculation === true,
        })
      : null,
  )
  return { mode, replanning }
}
