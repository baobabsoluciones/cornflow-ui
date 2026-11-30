/**
 * Replanning (premium module `recalculation` of cornflow-ui-enterprise): the banner at the top of
 * the app that follows the flow. After master data changes, the app asks the client's backend
 * whether the plan in force is out of date (`POST /update-plan-data/`) and, when it is, offers to
 * replan; replanning makes an execution, checks its data, and the banner says how it ended. The
 * data of a loaded execution, edited, is launched again the same way (`enableSolutionRecalculation`).
 *
 * The banner's `data-mode` is the step of the flow: the working ones show a spinner, the others
 * how it ended (or that it waits for the user to replan).
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { appBanner } from './premium'

/** The steps of the flow while it works. */
const WORKING = [
  'notifying',
  'preparing',
  'creating_execution',
  'data_check',
  'polling',
]

/** How a flow ends: nothing to replan, the execution it made, or an error. */
export type RecalculationEnd =
  | 'pending_master_replan'
  | 'no_changes'
  | 'negative_state'
  | 'ok_with_checks'
  | 'ok_no_checks'
  | 'error'

/** The replanning banner, once the page has had what decides it. */
export function recalculationBanner(page: Page): Promise<Locator> {
  return appBanner(page, 'recalculation-banner')
}

/**
 * Waits until the banner's flow has ended (not one of its working steps), up to `timeoutMs`: a
 * replanning waits for its execution. Returns how it ended.
 */
export async function recalculationEnd(
  page: Page,
  timeoutMs: number,
): Promise<RecalculationEnd> {
  const banner = page.getByTestId('recalculation-banner')
  await expect(banner, 'the replanning banner shows').toBeVisible()
  await expect
    .poll(async () => (await banner.getAttribute('data-mode')) ?? '', {
      message: 'the replanning ends',
      timeout: timeoutMs,
    })
    .not.toMatch(new RegExp(`^(${WORKING.join('|')})$`))
  return (await banner.getAttribute('data-mode')) as RecalculationEnd
}

/**
 * Whether the app tracks if the plan in force is up to date with the master data: both settings
 * of `latestPlanConfig` on (`enableLatestPlan`, `enableUpToDateTracking`), as the module asks.
 */
export function tracksUpToDate(parameters: Record<string, any>): boolean {
  const config = parameters.latestPlanConfig
  return (
    config?.enableLatestPlan === true && config?.enableUpToDateTracking === true
  )
}
