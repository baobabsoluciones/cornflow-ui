/**
 * Signing in, and keeping the session. The interface keeps its session in `sessionStorage`
 * (token, user id and whatever its sign-in flow adds), which Playwright's `storageState` leaves
 * out. So the set-up signs in through the form, as a user does, and keeps a copy of that
 * `sessionStorage`; a browser context opened for that user gets it back before the app loads.
 */
import {
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  test,
} from '@playwright/test'
import { type CornflowApi, CornflowApiError, type Session } from './cornflowApi'
import { claimTotpCode } from './totp'
import {
  cornflowApiFor,
  credentials,
  type Deployment,
  readDeployment,
  readSessionCredentials,
  readSessionStorage,
  storageStateFile,
} from './run'

/**
 * Runs `wait`, a wait of signing in that is not the test's own (for the next two-factor code, for
 * the limit of sign-ins a minute), and gives the test that time back: a test that signs in as
 * several users would otherwise run out of time waiting.
 */
async function outsideTheTestTime<T>(wait: () => Promise<T>): Promise<T> {
  let info: ReturnType<typeof test.info> | null = null
  try {
    info = test.info()
  } catch {
    // Not in a test: nothing to give back.
  }
  const timeout = info?.timeout
  if (!info || !timeout) return wait()
  // Room for the longest of them (two minutes of limit and a code) while it lasts, then the test
  // keeps its own time plus what the wait took.
  info.setTimeout(timeout + 3 * 60_000)
  const started = Date.now()
  try {
    return await wait()
  } finally {
    info.setTimeout(timeout + Date.now() - started)
  }
}

/**
 * Sends the sign-in form with `button` and waits for the backend's answer. When it says there
 * were too many attempts from this address (429, Cornflow 1.4), waits a minute and sends it
 * again. `fill`, when given, fills the form before each try: a two-factor code a minute old is
 * no good, so each try takes a new one. Returns the status of the answer.
 */
export async function submitSignIn(
  page: Page,
  button: Locator,
  fill?: () => Promise<void>,
): Promise<number> {
  for (let attempt = 1; ; attempt++) {
    if (fill) await fill()
    const answer = page.waitForResponse(
      (response) =>
        /\/login\/$|\/mfa\/verify\/$/.test(new URL(response.url()).pathname) &&
        response.request().method() === 'POST',
      { timeout: 30_000 },
    )
    await button.click()
    const status = (await answer).status()
    if (status !== 429 || attempt === 3) return status
    await outsideTheTestTime(() => page.waitForTimeout(61_000))
  }
}

/**
 * Where the sign-in has got to: `signed in`, or the step of the sign-in form (`data-step`:
 * `mfa-code`, `mfa-enroll`, `mfa-backup`) other than `credentials` and `from`; `failed` when it
 * gets to none.
 */
export async function signInStep(
  page: Page,
  from = 'credentials',
): Promise<string> {
  return page
    .waitForFunction(
      (from) => {
        if (
          sessionStorage.getItem('isAuthenticated') === 'true' &&
          !!sessionStorage.getItem('token')
        )
          return 'signed in'
        const step = document
          .querySelector('[data-step]')
          ?.getAttribute('data-step')
        return step && step !== 'credentials' && step !== from ? step : false
      },
      from,
      { timeout: 30_000 },
    )
    .then((handle) => handle.jsonValue() as Promise<string>)
    .catch(() => 'failed')
}

/**
 * Goes through the sign-in form as far as it can: the username and password and, with two-factor
 * authentication on and its secret, the code. Returns where it got to, as `signInStep` says it.
 */
export async function submitSignInForm(
  page: Page,
  username: string,
  password: string,
  totpSecret?: string,
): Promise<string> {
  await page.goto('/')
  await page.getByTestId('sign-in-username').fill(username)
  await page.getByTestId('sign-in-password').fill(password)
  await submitSignIn(page, page.getByTestId('sign-in-submit'))
  const outcome = await signInStep(page)
  if (outcome !== 'mfa-code' || !totpSecret) return outcome
  await submitSignIn(page, page.getByTestId('sign-in-mfa-submit'), async () =>
    page
      .getByTestId('sign-in-mfa-code')
      .fill(
        await outsideTheTestTime(() => claimTotpCode(totpSecret, username)),
      ),
  )
  return signInStep(page, 'mfa-code')
}

/**
 * Signs in through the sign-in form of the app and waits until the app has the session. With
 * two-factor authentication on, gives the code its secret makes. Says so plainly when the server
 * asks for what the suite cannot give: a code without the secret, turning two-factor
 * authentication on first, or a new password before going on.
 */
export async function signInThroughForm(
  page: Page,
  username: string,
  password: string,
  totpSecret?: string,
): Promise<void> {
  const outcome = await submitSignInForm(page, username, password, totpSecret)
  if (outcome === 'mfa-code') {
    throw new Error(
      `[cornflow-e2e] Could not sign in as "${username}": it has two-factor authentication ` +
        'on, and the suite has no secret to make its codes. For E2E_USER, set E2E_TOTP_SECRET ' +
        'to the secret of its authenticator (the one its QR code holds).',
    )
  }
  if (outcome === 'mfa-enroll') {
    throw new Error(
      `[cornflow-e2e] Could not sign in as "${username}": the server requires two-factor ` +
        'authentication, and this user has not turned it on. For E2E_USER, sign in once in the ' +
        'app, turn it on, and give the suite its secret in E2E_TOTP_SECRET.',
    )
  }
  if (outcome !== 'signed in') {
    throw new Error(
      `[cornflow-e2e] Could not sign in as "${username}" through the sign-in form.`,
    )
  }
  if (
    (await page.evaluate(() => sessionStorage.getItem('pwdChangeRequired'))) ===
    'true'
  ) {
    throw new Error(
      `[cornflow-e2e] "${username}" signed in, but the server asks them to change their ` +
        'password before going on (expired, or to be changed on the first sign-in), and the app ' +
        'keeps them on their settings until then. Change it first; in disposable mode, the ' +
        'server must not ask it of the users the suite creates.',
    )
  }
  // The app keeps the user's roles once it has them (`userRoles`, `isAdmin`…), which the suite
  // reads from the session: a sign-in is done when they are there.
  await page
    .waitForFunction(() => sessionStorage.getItem('userRoles') !== null, null, {
      timeout: 30_000,
    })
    .catch(() => {
      throw new Error(
        `[cornflow-e2e] "${username}" signed in, but the app did not get their roles.`,
      )
    })
  await page.waitForLoadState('networkidle')
}

/** Everything the page keeps in `sessionStorage`. */
export function readPageSessionStorage(
  page: Page,
): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const entries: Record<string, string> = {}
    for (let index = 0; index < sessionStorage.length; index++) {
      const key = sessionStorage.key(index)
      if (key !== null) entries[key] = sessionStorage.getItem(key) ?? ''
    }
    return entries
  })
}

/**
 * Marks every page of `context` as the suite's, before the app starts: only on such a page does
 * the app publish `window.cornflowUi.describe()` (`src/utils/appDescription.ts`). Every context
 * the suite opens is marked: the `context` fixture, `newSignedInContext` and the set-up's.
 */
export async function markForTheSuite(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    ;(window as { __cornflowE2E?: boolean }).__cornflowE2E = true
  })
}

/** What the app says it is made of: `window.cornflowUi.describe()`. */
export async function readDescription(page: Page): Promise<Deployment> {
  await page
    .waitForFunction(() => !!(window as any).cornflowUi, null, {
      timeout: 60_000,
    })
    .catch(() => {
      throw new Error(
        '[cornflow-e2e] The app did not publish window.cornflowUi.describe(). It needs a core ' +
          'that has it, and a page the suite marked before the app started (markForTheSuite).',
      )
    })
  return page.evaluate(() => (window as any).cornflowUi.describe())
}

/** Per worker, the token each of the run's users last signed in with, and when. */
const issued = new Map<string, { token: string; at: number }>()

/**
 * How long a token is used again: Cornflow 1.4 gives access tokens of 15 minutes, so a test that
 * starts with one has 7 minutes left at least.
 */
const REUSE_MS = 8 * 60_000

/**
 * The `sessionStorage` of one of the run's users, with a token that has not run out: the one the
 * set-up saved expires (Cornflow 1.4), so each worker signs in again through the API, and uses
 * that token for some minutes, as Cornflow lets an address sign in only so many times a minute.
 *
 * The page gets no refresh token: the app would spend it on renewing, or revoke it on signing
 * out, and leave the other tests of the worker with a token that no longer works.
 */
export async function freshSessionStorage(
  user: string,
  baseURL: string | undefined = process.env.PLAYWRIGHT_BASE_URL,
): Promise<Record<string, string>> {
  let last = issued.get(user)
  if (!last || Date.now() - last.at > REUSE_MS) {
    const { username, password, totpSecret } = readSessionCredentials(user)
    const api = cornflowApiFor(readDeployment(), baseURL)
    last = {
      token: (
        await outsideTheTestTime(() =>
          loginWithinLimit(api, username, password, totpSecret),
        )
      ).token,
      at: Date.now(),
    }
    issued.set(user, last)
  }
  const entries = { ...readSessionStorage(user) }
  delete entries.refreshToken
  return { ...entries, token: last.token }
}

/** Signs in through the API, waiting a minute when Cornflow says there were too many (429). */
export async function loginWithinLimit(
  api: CornflowApi,
  username: string,
  password: string,
  totpSecret?: string,
): Promise<Session> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await api.login(username, password, totpSecret)
    } catch (error) {
      if (
        !(error instanceof CornflowApiError) ||
        error.status !== 429 ||
        attempt === 3
      )
        throw error
      await new Promise((resolve) => setTimeout(resolve, 61_000))
    }
  }
}

/**
 * Signs `api` in as the user the suite signs in with (`credentials()`), as `loginWithinLimit`
 * does, without the wait counting towards the test's time: a test that starts signed out (the
 * sign-in tests) comes after others that signed in many times in the same minute.
 */
export function signInWithinLimit(api: CornflowApi): Promise<Session> {
  const { username, password, totpSecret } = credentials()
  return outsideTheTestTime(() =>
    loginWithinLimit(api, username, password, totpSecret),
  )
}

/**
 * Puts the session of one of the run's users back into the `sessionStorage` of every tab of
 * `context`, before the app loads: `entries`, from `freshSessionStorage`. Only on the first page
 * of each tab, so that signing out in a test is not undone by the next page it opens. The context
 * has to have that user's `storageState` too.
 */
export async function restoreSession(
  context: BrowserContext,
  entries: Record<string, string>,
): Promise<void> {
  await context.addInitScript((entries: Record<string, string>) => {
    // A new tab starts on about:blank, where sessionStorage cannot be read: only the app's pages.
    if (!location.protocol.startsWith('http')) return
    if (sessionStorage.length) return
    for (const [key, value] of Object.entries(entries))
      sessionStorage.setItem(key, value)
  }, entries)
}

/**
 * A second browser context, signed in as one of the run's users, for a test that needs two at
 * once. Its pages are not checked for untranslated keys nor for errors of the app: the test's own
 * `page` is.
 */
export async function newSignedInContext(
  browser: Browser,
  user: string,
  options: Parameters<Browser['newContext']>[0] = {},
): Promise<BrowserContext> {
  const entries = await freshSessionStorage(user, options.baseURL)
  const context = await browser.newContext({
    ...options,
    storageState: storageStateFile(user),
  })
  await markForTheSuite(context)
  await restoreSession(context, entries)
  return context
}
