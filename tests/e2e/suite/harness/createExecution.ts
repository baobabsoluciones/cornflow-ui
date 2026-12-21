/**
 * The create-execution page of core, step by step as a user goes through it: bring the data in,
 * name the execution, run the data checks, set its parameters and launch it. An app may replace
 * the page with its own flow (`createExecution.component`); `openCreateExecution` tells.
 *
 * The page has two layouts (`newExecutionLayout`): one page, with the launch panel next to the
 * data, or the steps Data, Review and Launch. The helpers here open the step they need, so a spec
 * reads the same in both.
 */
import { expect, test, type Page } from '@playwright/test'
import { ExecutionState, isExecutionActive } from './cornflowApi'
import { openFromMenu } from './navigation'
import { premiumModule } from './premium'
import type { Deployment } from './run'
import { allowFor } from './timing'
import type { DatasetKind, Uat } from './uat'

export const CREATE_EXECUTION = '/project-execution'

/** How long the data checks may take: a run of the DAG's checks, queued in Airflow first. */
const CHECKS_TIMEOUT = 120_000
/** How long a launch may take to be accepted. */
const LAUNCH_TIMEOUT = 60_000

/** How a run of the data checks ended (`data-status` of `ChecksStatus`). */
export type ChecksOutcome = 'ok' | 'warnings' | 'errors'

/** Whether the side menu offers this user "New execution", folded or not. */
export async function offersNewExecution(page: Page): Promise<boolean> {
  const button = page
    .getByTestId('app-drawer-new-execution')
    .or(page.getByTestId('app-drawer-rail-new-execution'))
  return (await button.count()) > 0
}

/** Opens the page; false when the app has its own flow instead of core's. */
export async function openCreateExecution(page: Page): Promise<boolean> {
  await openFromMenu(page, CREATE_EXECUTION)
  await page.waitForLoadState('networkidle')
  return (
    (await page.getByTestId('data-card').count()) > 0 &&
    (await page
      .getByTestId('launch-panel')
      .or(page.getByTestId('execution-steps'))
      .count()) > 0
  )
}

/**
 * Shows the tables of the data loaded: the Review step, or, on one page, past what the data step
 * says about the files ("Continue to review"). Does nothing when they are on screen.
 */
export async function openReview(page: Page): Promise<void> {
  if (await page.getByTestId('review-step').isVisible()) return
  const step = page.getByTestId('execution-step-review')
  await (
    (await step.count()) ? step : page.getByTestId('create-execution-next')
  ).click()
  await expect(page.getByTestId('review-step')).toBeVisible()
}

/** Shows the launch panel: the Launch step, where the page goes by steps. */
export async function openLaunch(page: Page): Promise<void> {
  if (await page.getByTestId('launch-panel').isVisible()) return
  await page.getByTestId('execution-step-launch').click()
  await expect(page.getByTestId('launch-panel')).toBeVisible()
}

/**
 * Whether the page sends the files it loads to the client's ETL for `schema` (premium module
 * `etl`), which reads them its own way, instead of reading them in the browser.
 */
export function filesGoToEtl(deployment: Deployment, schema: string): boolean {
  return premiumModule(deployment, 'etl', schema).active
}

/**
 * Whether the data card shows the review of the client's ETL (premium module `etl`): each table
 * says where it came from, and a table of one record is listed a field a row.
 */
export async function showsEtlReview(page: Page): Promise<boolean> {
  return (
    (await page
      .getByTestId('data-card')
      .getByTestId('table-source-origin')
      .count()) > 0
  )
}

/** Whether the page loads data from files (JSON among them) here. */
export async function loadsJsonFiles(page: Page): Promise<boolean> {
  const input = page.getByTestId('data-card-file-input')
  if (!(await input.count())) return false
  const accept = (await input.getAttribute('accept')) ?? ''
  return !accept || accept.toLowerCase().includes('.json')
}

/**
 * The button that loads the data where it may also come from the database (premium ETL): files
 * picked there wait for it. Files alone are read as soon as they are picked.
 */
export const loadButton = (page: Page) => page.getByTestId('data-card-get-data')

/**
 * Picks data files, which are read at once (or loaded with the button, see `loadButton`), and
 * waits for what the page makes of them: loaded, with the tables on screen, or not, when a file
 * could not be read, the data does not follow the schema or something needs the user (a table
 * that is missing or under another name).
 */
async function pickAndLoad(
  page: Page,
  files: string | string[],
): Promise<'loaded' | 'error'> {
  await page.getByTestId('data-card-file-input').setInputFiles(files)
  if (await loadButton(page).isVisible()) await loadButton(page).click()
  const card = page.getByTestId('data-card')
  const understood = page.getByTestId('data-step-list')
  await expect(async () => {
    const status = await card.getAttribute('data-load-status')
    expect(
      status === 'loaded' ||
        status === 'error' ||
        (await understood.isVisible()),
    ).toBe(true)
  }).toPass({ timeout: 60_000 })
  if ((await card.getAttribute('data-load-status')) !== 'loaded') return 'error'
  await openReview(page)
  return 'loaded'
}

/** Picks a data file and loads it. Returns whether it ended loaded or with errors. */
export async function loadDataFile(
  page: Page,
  file: string,
): Promise<'loaded' | 'error'> {
  return pickAndLoad(page, file)
}

const DATASET_NAMES: Record<DatasetKind, string> = {
  valid: 'valid',
  withErrors: 'with errors',
  withWarnings: 'with warnings',
}

/**
 * Loads a dataset of the UAT file from its JSON file, as the user does. Skips the test when the
 * file does not give that dataset or the page does not take JSON files here (an app that brings
 * its data from a database, for instance).
 */
export async function loadDataset(
  page: Page,
  uat: Uat,
  schema: string,
  dataset: DatasetKind,
): Promise<void> {
  const file = uat.schemas[schema]?.datasets[dataset]
  test.skip(
    !file,
    `the UAT file has no ${DATASET_NAMES[dataset]} dataset for ${schema}`,
  )
  test.skip(
    !(await loadsJsonFiles(page)),
    'the create-execution page does not load JSON data files here',
  )
  expect(await loadDataFile(page, file!), 'the data loads').toBe('loaded')
}

/** Gives the execution its name: the one the suite gives it, so the clean-up finds it. */
export async function nameExecution(page: Page, name: string): Promise<void> {
  await openLaunch(page)
  await page.getByTestId('launch-panel-name').fill(name)
}

/** Whether the page offers the data checks (the DAG has instance checks). */
export async function hasDataChecks(page: Page): Promise<boolean> {
  await openLaunch(page)
  return (await page.getByTestId('checks-run').count()) > 0
}

/** Runs the data checks and waits for how they end. */
export async function runDataChecks(page: Page): Promise<ChecksOutcome> {
  allowFor(CHECKS_TIMEOUT)
  await openLaunch(page)
  await page.getByTestId('checks-run').click()
  const status = page.getByTestId('checks-status')
  await expect(status).toHaveAttribute(
    'data-status',
    /^(ok|warnings|errors)$/,
    {
      timeout: CHECKS_TIMEOUT,
    },
  )
  return (await status.getAttribute('data-status')) as ChecksOutcome
}

/**
 * The parameters of the execution. Only within it: a table of parameters of the data, on the same
 * page, names its rows the same way (`parameter-<key>`).
 */
const parametersForm = (page: Page) => page.getByTestId('parameters-form')

/** Opens the "Advanced" parameters (the solver goes there), when the page has them. */
export async function openAdvancedParameters(page: Page): Promise<void> {
  const advanced = parametersForm(page).getByTestId('parameters-advanced')
  if (
    (await advanced.count()) &&
    (await advanced.getAttribute('aria-expanded')) !== 'true'
  ) {
    await advanced.click()
  }
}

/**
 * Sets a parameter of the execution (the solver among them) as the user would: the buttons, the
 * dropdown, the switch or the field of that parameter, opening "Advanced" when it is there.
 * Returns false when the page does not offer that parameter.
 */
export async function setParameter(
  page: Page,
  key: string,
  value: unknown,
): Promise<boolean> {
  await openLaunch(page)
  const field = parametersForm(page).getByTestId(`parameter-${key}`)
  if (!(await field.count())) await openAdvancedParameters(page)
  if (!(await field.count())) return false

  const text = String(value)
  const option = field.locator(`[role="radio"][title="${text}"]`)
  const select = field.locator('select')
  const toggle = field.locator('[role="switch"]')
  if (await option.count()) {
    await option.click()
    await expect(option).toHaveAttribute('aria-checked', 'true')
  } else if (await select.count()) {
    await select.selectOption(text)
  } else if (await toggle.count()) {
    if ((await toggle.getAttribute('aria-checked')) !== text)
      await toggle.click()
  } else {
    const input = field.locator('input').first()
    await input.fill(text)
    await input.blur()
  }
  return true
}

/** The button that launches the execution. */
export const resolveButton = (page: Page) =>
  page.getByTestId('launch-panel-resolve')

/**
 * Launches the execution and waits until it ends, `timeoutMs` at most (see `executionTimeout`).
 * Returns its state (`ExecutionState`).
 */
export async function launchAndWait(
  page: Page,
  timeoutMs: number,
): Promise<number> {
  allowFor(LAUNCH_TIMEOUT + timeoutMs)
  await openLaunch(page)
  await resolveButton(page).click()
  const result = page.getByTestId('launch-result')
  const refused = page.getByTestId('launch-panel-error')
  await expect(result.or(refused)).toBeVisible({ timeout: LAUNCH_TIMEOUT })
  if (await refused.isVisible()) {
    throw new Error(
      `The execution could not be launched: ${(await refused.innerText()).trim()}`,
    )
  }
  // Queued (-7) until the store has it, then as Cornflow reports it.
  await expect
    .poll(
      async () =>
        !isExecutionActive(Number(await result.getAttribute('data-state'))),
      {
        timeout: timeoutMs,
        intervals: [1000],
        message: 'the launched execution ends',
      },
    )
    .toBe(true)
  return Number(await result.getAttribute('data-state'))
}

/** Opens the result of the execution just launched, as the user does once it has ended. */
export async function openResult(page: Page): Promise<void> {
  const view = page.getByTestId('launch-result-view')
  await expect(view, 'the result can be opened').toBeEnabled()
  await view.click()
  await page.waitForURL((url) => !url.href.endsWith(CREATE_EXECUTION))
}

/** Rows the data tables on screen show, counting only those done loading. */
export async function shownRows(page: Page): Promise<number> {
  await openReview(page)
  const rows = await page
    .locator('[data-testid="data-table"][data-status="ready"]:visible')
    .evaluateAll((tables) =>
      tables.map((table) => Number(table.getAttribute('data-rows') ?? 0)),
    )
  return rows.reduce((total, count) => total + count, 0)
}

export { ExecutionState }

/** Whether the page takes data files with the extension `extension` (`xlsx`, `csv`, `json`). */
export async function acceptsFiles(
  page: Page,
  extension: string,
): Promise<boolean> {
  const input = page.getByTestId('data-card-file-input')
  if (!(await input.count())) return false
  const accept = (await input.getAttribute('accept')) ?? ''
  return !accept || accept.toLowerCase().includes(`.${extension}`)
}

/** Picks several data files at once and loads them. Returns whether it ended loaded or with errors. */
export async function loadDataFiles(
  page: Page,
  files: string[],
): Promise<'loaded' | 'error'> {
  return pickAndLoad(page, files)
}

/**
 * Downloads the data loaded on the page to Excel, from the data card's Excel menu, into the test's
 * output. Returns where it went.
 */
export async function downloadDataExcel(page: Page): Promise<string> {
  await openReview(page)
  await page.getByTestId('data-card-excel').click()
  const [downloaded] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('data-card-excel-download').click(),
  ])
  const file = test.info().outputPath(downloaded.suggestedFilename())
  await downloaded.saveAs(file)
  return file
}

/** Overwrites the data loaded on the page with an Excel workbook, from the data card's Excel menu. */
export async function overwriteWithExcel(
  page: Page,
  file: string,
): Promise<void> {
  await openReview(page)
  await page.getByTestId('data-card-excel').click()
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('data-card-excel-upload').click(),
  ])
  await chooser.setFiles(file)
}

/**
 * Turns the launch into "create with this solution" (developer mode: the "⋮" next to the launch
 * button) and picks the solution file. Returns whether the page took it, or what it found wrong.
 */
export async function pickSolution(
  page: Page,
  file: string,
): Promise<'taken' | 'refused'> {
  await openLaunch(page)
  if (!(await page.getByTestId('launch-panel-solution').count())) {
    await page.getByTestId('launch-panel-more').click()
    await page.getByTestId('launch-panel-solution-mode').click()
  }
  await page.getByTestId('launch-panel-solution-input').setInputFiles(file)
  const taken = page.getByTestId('launch-panel-solution-file')
  const refused = page.getByTestId('launch-panel-solution-error')
  await expect(taken.or(refused)).toBeVisible()
  return (await taken.isVisible()) ? 'taken' : 'refused'
}
