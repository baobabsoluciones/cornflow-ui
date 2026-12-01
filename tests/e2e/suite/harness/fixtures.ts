/**
 * The `test` every spec of the suite uses (and the specs of the layers and apps that build on
 * it): Playwright's, with what a test of a deployment needs.
 *
 *   import { test, expect } from '../harness/fixtures'
 *   import { parametersFor } from '../harness/run'
 *
 *   test('…', async ({ page, deployment, uat, api }) => {
 *     test.skip(!parametersFor(deployment).solverConfig?.showSolverStep, 'no solver step here')
 *     …
 *   })
 *
 * - `deployment`: what `describe()` said once signed in (see harness/run.ts). A test reads what is
 *   on and off from it, and skips with the reason what does not apply: the coverage report
 *   lists those reasons.
 * - `uat`: the app's UAT file, checked (harness/uat.ts).
 * - `session`: the run's user the page is signed in as: `default` unless the test or its project
 *   says otherwise (`test.use({ session: 'viewer' })`), or null to start signed out.
 * - `api`: the Cornflow API as that same user, so what a test makes there is what the page shows.
 *   What it creates is deleted when the test ends.
 * - `checkTranslations`: on by default. Every screen the test goes through is checked for text
 *   keys shown untranslated, and the test fails listing them; those a known fault of core
 *   explains (harness/translations.ts) are noted instead, and listed by the coverage report.
 * - `checkAppErrors`: on by default. An uncaught error, an error inside a component or a 5xx
 *   response while the test runs fails it (harness/appErrors.ts), with the same handling of
 *   known faults. A test that causes one on purpose turns it off: `test.use({ checkAppErrors: false })`.
 * - `closePageSuggestions`: on by default where the app has the AI assistant (cornflow-ui-enterprise).
 *   Its page suggestions float over the page until closed, and the page closes them when they show,
 *   as a user does (harness/premium.ts). A test of the suggestions turns it off.
 */
import { test as base, expect } from '@playwright/test'
import type { CornflowApi } from './cornflowApi'
import {
  cornflowApiFor,
  type Deployment,
  readDeployment,
  readRun,
  type RunInfo,
  storageStateFile,
  uatFile,
} from './run'
import { watchContext } from './contextChecks'
import { closePageSuggestionsWhenShown } from './premium'
import {
  freshSessionStorage,
  markForTheSuite,
  restoreSession,
  signInWithinLimit,
} from './session'
import { loadUat, type Uat } from './uat'

interface TestFixtures {
  session: string | null
  /** The session's `sessionStorage`, signed in again for this test; null when signed out. */
  sessionEntries: Record<string, string> | null
  checkTranslations: boolean
  checkAppErrors: boolean
  closePageSuggestions: boolean
  api: CornflowApi
}

interface WorkerFixtures {
  deployment: Deployment
  run: RunInfo
  uat: Uat
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  deployment: [async ({}, use) => use(readDeployment()), { scope: 'worker' }],
  run: [async ({}, use) => use(readRun()), { scope: 'worker' }],
  uat: [async ({}, use) => use(loadUat(uatFile())), { scope: 'worker' }],

  session: ['default', { option: true }],
  checkTranslations: [true, { option: true }],
  checkAppErrors: [true, { option: true }],
  closePageSuggestions: [true, { option: true }],

  // Signed in again for each test: a saved session runs out, and its refresh token works once.
  sessionEntries: async ({ session, baseURL }, use) => {
    await use(session ? await freshSessionStorage(session, baseURL) : null)
  },

  // The session's browser state; its sessionStorage goes back in through `context` below.
  storageState: async ({ session }, use) => {
    await use(session ? storageStateFile(session) : undefined)
  },

  context: async (
    { context, sessionEntries, checkTranslations, checkAppErrors, deployment },
    use,
  ) => {
    await markForTheSuite(context)
    if (sessionEntries) await restoreSession(context, sessionEntries)
    const finish = await watchContext(context, deployment, {
      checkTranslations,
      checkAppErrors,
    })
    await use(context)
    await finish()
  },

  page: async ({ page, deployment, closePageSuggestions }, use) => {
    if (closePageSuggestions)
      await closePageSuggestionsWhenShown(page, deployment)
    await use(page)
  },

  api: async ({ sessionEntries, deployment, baseURL }, use) => {
    const api = cornflowApiFor(deployment, baseURL)
    const token = sessionEntries?.token
    if (token) api.useToken(token, Number(sessionEntries?.userId) || undefined)
    else await signInWithinLimit(api)
    await use(api)
    await api.cleanup()
  },
})

export { expect }
