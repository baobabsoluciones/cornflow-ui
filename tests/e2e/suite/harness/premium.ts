/**
 * The premium modules of cornflow-ui-enterprise, as the suite finds them in an app: whether one is
 * registered and on for a DAG, the DAG its calls name, its page and its banners. A spec of a module
 * skips, with the reason, where it is not on:
 *
 *   const chat = premiumModule(deployment, 'ai-chat')
 *   test.skip(!chat.active, chat.reason)
 *
 * What makes each one on is what the module itself reads in the app config, so the suite agrees
 * with the app. What depends on the user or on the backend at run time is not here, for the spec
 * to find out: the plan in force is off, as well, where the backend does not answer
 * `/plan-latest/` (`CornflowApi.latestPlan` throws then); the AI assistant is only for the roles
 * of `aiChat.roles`, and the ones its backend lets chat.
 */
import type { Locator, Page } from '@playwright/test'
import { openFromMenu } from './navigation'
import { type Deployment, parametersFor } from './run'

export type PremiumModuleId =
  | 'ai-chat'
  | 'latest-plan'
  | 'recalculation'
  | 'etl'

type Gate = (
  parameters: Record<string, any>,
  deployment: Deployment,
) => string | null

/** Per module, why it is not on for a DAG with these parameters, or null when it is. */
const GATES: Record<PremiumModuleId, Gate> = {
  // The AI assistant's `isEnabled` (aiChatAccess): an `aiChat` entry not turned off.
  'ai-chat': ({ aiChat }) => {
    if (!aiChat) return 'the app config has no parameters.aiChat'
    return aiChat.enabled === false ? 'parameters.aiChat.enabled is off' : null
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
 * `latestPlan`, `setLatestPlan`).
 */
export function externalSchema(
  deployment: Pick<Deployment, 'schemas'>,
  schema: string,
): string | undefined {
  return deployment.schemas.length > 1 ? schema : undefined
}

/** The route of the AI assistant's page. */
export const CHAT_ROUTE = '/ai-chat'

/**
 * Opens the AI assistant's page from the side menu, which links to it for the users who may chat.
 */
export async function openChat(page: Page): Promise<void> {
  await openFromMenu(page, CHAT_ROUTE)
}

/**
 * Closes the AI assistant's page suggestions whenever they show, as a user does who wants the
 * page under them: they float over its bottom right corner (over the launch button of a new
 * execution, for one) until closed, and stay closed for that kind of page in the session. Before
 * each action of the test, Playwright closes them if they are there. Nothing where the app does
 * not have the assistant.
 */
export async function closePageSuggestionsWhenShown(
  page: Page,
  deployment: Pick<Deployment, 'modules'>,
): Promise<void> {
  if (!deployment.modules.includes('ai-chat')) return
  await page.addLocatorHandler(
    page.getByTestId('page-suggestions'),
    (suggestions) => suggestions.getByTestId('page-suggestions-close').click(),
  )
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
