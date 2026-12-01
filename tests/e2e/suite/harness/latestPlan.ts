/**
 * The plan in force (premium module `latest-plan` of cornflow-ui-enterprise): the execution the
 * client's backend keeps as the plan of a DAG (`/external/plan-latest/`). The app loads it when it
 * opens and marks it in its tab (⭐) and in the history; without one, a banner says so. A finished
 * execution is set as the plan from the button over its data or from its detail in the history,
 * through a dialog that asks first.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  CornflowApiError,
  type CornflowApi,
  type LatestPlan,
} from './cornflowApi'
import { historyDates } from './history'
import { externalSchema } from './premium'
import type { Deployment } from './run'

/**
 * The plan in force of `schema` on the client's backend, as the app asks for it; null when there
 * is none. Skips the test when the backend does not answer the route: the app turns the plan in
 * force off then.
 */
export async function planInForce(
  api: CornflowApi,
  deployment: Deployment,
  schema: string,
): Promise<LatestPlan | null> {
  try {
    return await api.latestPlan(externalSchema(deployment, schema))
  } catch (error) {
    if (!(error instanceof CornflowApiError)) throw error
    test.skip(
      true,
      `the client's backend does not answer /plan-latest/ for ${schema} (${error.status}): ` +
        'the app turns the plan in force off',
    )
    throw error
  }
}

/**
 * The plan in force of `schema` and its execution as the user lists it (its name, when it was
 * made…). Skips the test when there is none, or when the user does not see it: the app cannot
 * load it for them either.
 */
export async function planWithExecution(
  api: CornflowApi,
  deployment: Deployment,
  schema: string,
): Promise<{
  plan: LatestPlan
  execution: NonNullable<Awaited<ReturnType<CornflowApi['execution']>>>
}> {
  const plan = await planInForce(api, deployment, schema)
  test.skip(!plan, `the client's backend has no plan in force for ${schema}`)
  const execution = await api.execution(plan!.executionId)
  test.skip(
    !execution,
    `the plan in force (${plan!.executionId}) is not among the executions the user sees`,
  )
  return { plan: plan!, execution: execution! }
}

/** Whether the app may set an execution in this state as the plan: finished (1, 2) or not run (-4). */
export const canBePlan = (state: number): boolean => [1, 2, -4].includes(state)

/** The button over an execution's data that sets it as the plan, or says it is. */
export const planButton = (page: Page): Locator =>
  page.getByTestId('latest-plan-fab')

/**
 * The dialog that asks before setting an execution as the plan (open): the execution, the plan it
 * replaces, and its buttons. The buttons are the dialog's own (enterprise's `primary-btn` and
 * `secondary-btn`).
 */
export function planDialog(page: Page): {
  content: Locator
  execution: Locator
  replaces: Locator
  confirm: Locator
  cancel: Locator
} {
  // Closed, a dialog stays in the page hidden: the one open is the visible one.
  const content = page
    .getByTestId('latest-plan-modal')
    .filter({ visible: true })
  const dialog = page.locator('.v-overlay__content').filter({ has: content })
  return {
    content,
    execution: content.getByTestId('latest-plan-modal-execution'),
    replaces: content.getByTestId('latest-plan-modal-replace'),
    confirm: dialog.locator('.primary-btn'),
    cancel: dialog.locator('.secondary-btn'),
  }
}

/**
 * Lists in the history (open) the days around when an execution was made, so it is listed however
 * old it is: the history opens on the last days. A day either side covers the time zone of the
 * browser, which the history groups by.
 */
export async function historyAround(
  page: Page,
  createdAt: string,
): Promise<void> {
  const made = new Date(
    /[zZ]|[+-]\d\d:?\d\d$/.test(createdAt) ? createdAt : `${createdAt}Z`,
  )
  const day = (offset: number) =>
    new Date(made.getTime() + offset * 86_400_000).toISOString().slice(0, 10)
  await historyDates(page, { from: day(-1), to: day(1) })
}

/** Whether the tab of the plan carries the star, with the parameters of its DAG (`parametersFor`). */
export function starInTab(parameters: Record<string, any>): boolean {
  return parameters.latestPlanConfig?.showStarInTabBar !== false
}

/** Expects the tab `tab` with the star of the plan, or without it. */
export async function expectStar(
  tab: Locator,
  star: boolean,
  what: string,
): Promise<void> {
  if (star) await expect(tab, `${what} carries the star`).toContainText('⭐')
  else await expect(tab, `${what} carries no star`).not.toContainText('⭐')
}
