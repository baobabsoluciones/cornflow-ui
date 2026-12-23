/**
 * Whether the user may create, edit and delete the executions of a DAG: the `read_only_schemas` of
 * their roles in the project's `rolesConfig`. The backend still decides; this hides what it would
 * refuse.
 */
import { computed, type ComputedRef } from 'vue'
import rolesConfig from '@/app/rolesConfig'
import { canEditSchema } from '@cornflow-ui/core/services/rolePermissions'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'

/** The view that creates executions, closed on the DAGs the user only reads. */
export const CREATE_EXECUTION_VIEW = 'project-execution'

/** Whether a user with `roleNames` may create, edit and delete the executions of `schema`. */
export function canEditExecutions(roleNames: string[] | string | undefined, schema: string): boolean {
  return canEditSchema(roleNames, schema, rolesConfig)
}

/** Whether the signed-in user may create, edit and delete the executions of the active DAG. */
export function useCanEditExecutions(): ComputedRef<boolean> {
  const store = useGeneralStore()
  return computed(() =>
    canEditExecutions(
      store.getUser?.roles?.map((role: { name: string }) => role.name) ?? [],
      store.getSchemaName,
    ),
  )
}
