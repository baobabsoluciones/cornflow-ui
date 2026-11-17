/**
 * useExecutionLanding — the page an execution opens on once it is loaded: its default view.
 *
 * Loading an execution (from the side menu's selector, or "Load" in the history) and viewing the
 * one just launched open the page set by `executionDefaultView`, else the first page of its
 * results, else the first page of its input data. The pages are the side menu's, so a page the user's role or the active DAG does not
 * offer is never opened. Results are empty without a solution, so an execution without one opens
 * a page outside its results. A user already on a page of the loaded execution stays on it (now
 * showing the other execution), so the same table can be compared between executions.
 */
import { useRoute, useRouter } from 'vue-router'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import { getAppParameters } from '@cornflow-ui/core/utils/appParameters'
import { isOnInstanceDependentRoute } from '@cornflow-ui/core/utils/instanceDependentRoutes'
import {
  useDrawerSections,
  type DrawerPage,
  type DrawerSection,
} from '@cornflow-ui/core/composables/navigation/useDrawerSections'

/** The first route of `page`: its own, else the first one of its pages, depth first. */
function firstRoute(page: DrawerPage | undefined): string | null {
  if (!page) return null
  if (page.to) return page.to
  for (const sub of page.subPages ?? []) {
    const to = firstRoute(sub)
    if (to) return to
  }
  return null
}

/** The first route of the menu at `path` or below it (`/results` → its first page). */
function routeAt(pages: DrawerPage[], path: string): string | null {
  for (const page of pages) {
    if (page.to && (page.to === path || page.to.startsWith(`${path}/`))) return page.to
    const below = routeAt(page.subPages ?? [], path)
    if (below) return below
  }
  return null
}

/**
 * The route to open once an execution is loaded and selected, or `null` to stay on `path`.
 *
 * @param sections the side menu's groups, built for the loaded execution
 * @param path the route on screen; a page of the selected execution (see
 *   `isOnInstanceDependentRoute`) is kept
 * @param view `executionDefaultView`: a route of the menu without its leading slash, e.g.
 *   `'plan-summary'`, or a group of routes (`'results'`, `'input-data'`) for its first page
 * @param hasSolution whether the loaded execution has a solution
 */
export function resolveExecutionLanding({
  sections,
  path,
  view,
  hasSolution,
}: {
  sections: DrawerSection[]
  path: string
  view?: string | null
  hasSolution: boolean
}): string | null {
  if (isOnInstanceDependentRoute(path)) return null

  const offered = hasSolution ? sections : sections.filter((s) => s.key !== 'results')
  const configured = view?.replace(/^\/+/, '')
  const target =
    (configured ? routeAt(offered, `/${configured}`) : null) ??
    firstRoute(offered.find((s) => s.key === 'results')) ??
    firstRoute(offered.find((s) => s.key === 'input-data'))
  return target && target !== path ? target : null
}

export function useExecutionLanding() {
  const store = useGeneralStore()
  const router = useRouter()
  const route = useRoute()
  const { sections } = useDrawerSections()

  /**
   * Opens the default view of the selected execution; call it once the execution is selected.
   * Resolves whether it moved to another page.
   */
  async function openSelectedExecution(): Promise<boolean> {
    const target = resolveExecutionLanding({
      sections: sections.value,
      path: route.path,
      view: getAppParameters()?.executionDefaultView,
      hasSolution: store.selectedExecution?.hasSolution() === true,
    })
    if (!target) return false
    return !(await router.push(target))
  }

  return { openSelectedExecution }
}
