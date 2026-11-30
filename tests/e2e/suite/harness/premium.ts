/**
 * The premium modules of cornflow-ui-enterprise, as the suite finds them in an app: whether one is
 * registered and on for a DAG, the DAG its calls name, its page and its banners. A spec of a module
 * skips, with the reason, where it is not on:
 *
 *   const agent = premiumModule(deployment, 'agent')
 *   test.skip(!agent.active, agent.reason)
 *
 * What makes each one on is what the module itself reads in the app config, so the suite agrees
 * with the app. What the module also asks its backend at run time is not here: the plan in force
 * is off, as well, where the backend does not answer `/plan-latest/` (`CornflowApi.latestPlan`
 * throws then, for its spec to skip).
 */
import type { Locator, Page } from '@playwright/test'
import { openFromMenu } from './navigation'
import { type Deployment, parametersFor } from './run'

export type PremiumModuleId = 'agent' | 'latest-plan' | 'recalculation' | 'etl'

type Gate = (
  parameters: Record<string, any>,
  deployment: Deployment,
) => string | null

/** Per module, why it is not on for a DAG with these parameters, or null when it is. */
const GATES: Record<PremiumModuleId, Gate> = {
  // The module's `isEnabled`: an `agent` entry not turned off.
  agent: ({ agent }) => {
    if (!agent) return 'the app config has no parameters.agent'
    return agent.enabled === false ? 'parameters.agent.enabled is off' : null
  },
  // LatestPlanRepository: only with an external app, and not turned off (and a backend that
  // answers, which the spec finds out).
  'latest-plan': ({ latestPlanConfig }, { hasExternalApp }) => {
    if (!hasExternalApp)
      return 'the app has no external backend (VITE_APP_EXTERNAL_APP), which the plan in force needs'
    return latestPlanConfig?.enableLatestPlan === false
      ? 'latestPlanConfig.enableLatestPlan is off'
      : null
  },
  // The recalculation store: on a master table edit, or on the solution.
  recalculation: (parameters) =>
    parameters.enableRecalculationOnMasterEdit === true ||
    parameters.enableSolutionRecalculation === true
      ? null
      : 'neither enableRecalculationOnMasterEdit nor enableSolutionRecalculation is on',
  // useInstanceProcessing: the ETL backend loads the files, or its review is on.
  etl: ({ etl }) =>
    etl?.useEtlBackend || etl?.enableEtlMetadataAndReview
      ? null
      : 'neither etl.useEtlBackend nor etl.enableEtlMetadataAndReview is on',
}

/**
 * Whether the premium module `id` is on in the app for `schema` (by default the DAG the app opens
 * with): registered (`describe().modules`) and turned on in that DAG's parameters. When it is not,
 * `reason` says why, for the test to skip with.
 */
export function premiumModule(
  deployment: Deployment,
  id: PremiumModuleId,
  schema: string = deployment.schemas[0],
): { active: boolean; reason: string } {
  if (!deployment.modules.includes(id)) {
    return {
      active: false,
      reason: `the app does not register the premium module "${id}" (cornflow-ui-enterprise)`,
    }
  }
  const off = GATES[id](parametersFor(deployment, schema), deployment)
  return off
    ? {
        active: false,
        reason: `the premium module "${id}" is off for ${schema}: ${off}`,
      }
    : { active: true, reason: '' }
}

/**
 * The DAG the premium modules name in their calls to the client's backend (`?schema=`) for
 * `schema`: only when the app works on several; with one, none (harness/cornflowApi.ts
 * `latestPlan`, `checkUpToDate`).
 */
export function externalSchema(
  deployment: Pick<Deployment, 'schemas'>,
  schema: string,
): string | undefined {
  return deployment.schemas.length > 1 ? schema : undefined
}

/** The route of the agent's page (`/agent`), as the module builds it from `agent.routePath`. */
export function agentRoute(deployment: Deployment): string {
  const routePath = parametersFor(deployment).agent?.routePath ?? '/agent'
  return `/${String(routePath).trim().replace(/^\//, '')}`
}

/** Opens the agent's page from the side menu, which links to it when the user's role may see it. */
export async function openAgent(
  page: Page,
  deployment: Deployment,
): Promise<void> {
  await openFromMenu(page, agentRoute(deployment))
}

/**
 * The banner `testId` at the top of the app (`latest-plan-banner`, `recalculation-banner`), once
 * the page has had what decides it: the modules ask their backend after the page loads, so until
 * then a banner that has to show is not there yet, and one that must not may still come.
 */
export async function appBanner(page: Page, testId: string): Promise<Locator> {
  await page.waitForLoadState('networkidle')
  return page.getByTestId('app-top-stack').getByTestId(testId)
}
