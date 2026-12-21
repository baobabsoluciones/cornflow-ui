/**
 * Keeps the draft of a new execution saved while the user works on it, so that a reload or a
 * closed tab loses nothing: the flow offers it again when it opens (`draft.readDraft()`).
 *
 * It saves a moment after the last change (the data, the name, the parameters, the files, the
 * step), and only while there is something to lose. Call it in the `setup` of a flow, with the
 * draft of `useExecutionDraft()`.
 */
import { getCurrentScope, onScopeDispose, watch } from 'vue'
import type { ExecutionDraftController } from './useExecutionDraft'

/** How long after the last change the draft is saved. */
export const DRAFT_AUTOSAVE_DELAY_MS = 800

export function useDraftAutosave(
  draft: ExecutionDraftController,
  delay: number = DRAFT_AUTOSAVE_DELAY_MS,
) {
  let timer: ReturnType<typeof setTimeout> | null = null

  /** Forgets a save that was about to happen. */
  function cancel() {
    if (timer) clearTimeout(timer)
    timer = null
  }

  const worthSaving = () =>
    draft.hasProgress && !draft.launch.running && draft.loadStatus !== 'loading'

  function schedule() {
    cancel()
    if (!worthSaving()) return
    timer = setTimeout(() => {
      timer = null
      if (worthSaving()) void draft.saveDraft()
    }, delay)
  }

  // The data and the parameters are replaced, not changed in place, on every edit.
  watch(
    () => [
      draft.execution.instance,
      draft.execution.name,
      draft.execution.description,
      draft.execution.config,
      draft.filters,
      draft.files,
      draft.step,
      draft.reading,
      draft.pendingChangesCount,
      draft.loadStatus,
    ],
    schedule,
  )

  if (getCurrentScope()) onScopeDispose(cancel)

  return { cancel }
}
