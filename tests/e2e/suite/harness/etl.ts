/**
 * The ETL of the client's backend (premium module `etl` of cornflow-ui-enterprise), as core's
 * create-execution page uses it: the files a user loads, or none to bring the data from the
 * database, go with the load filters to `POST /external/etl/`, whose answer is the data; with its
 * review on, each table says where it came from, and the launch sends the review to
 * `POST /external/etl/update/`, whose answer is the data the execution gets.
 *
 * What the backend got and answered is read from the requests of the page itself: the suite does
 * not call the ETL on its own, which may cost or count for the client.
 */
import { expect, type Page, type Response } from '@playwright/test'
import { reviewTable, openReviewTable } from './editData'
import { fieldRows, rowsOnScreen } from './executionData'
import type { JsonSchema } from './cornflowApi'
import type { Deployment } from './run'
import type { FilterValue } from './uat'

/** A field of a multipart form: its value, or the name of the file it carries. */
export interface FormPart {
  name: string
  filename?: string
  value?: string
}

/**
 * Keeps, in the page, the fields of each multipart form it sends from now on, by URL. The browser
 * does not give a test the body of a request that carries a file, so they are read as the app
 * hands them to `fetch`. Until the page reloads.
 */
export async function recordForms(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as {
      __e2eForms?: { url: string; parts: FormPart[] }[]
      fetch: typeof fetch
    }
    if (w.__e2eForms) return
    w.__e2eForms = []
    const send = w.fetch.bind(window)
    w.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body instanceof FormData)
        w.__e2eForms!.push({
          url: input instanceof Request ? input.url : String(input),
          parts: [...init.body.entries()].map(([name, value]) =>
            typeof value === 'string'
              ? { name, value }
              : { name, filename: (value as File).name },
          ),
        })
      return send(input, init)
    }
  })
}

/** The fields of the forms the page sent to `POST /external<path>` since `recordForms`. */
export async function sentForms(
  page: Page,
  path: string,
): Promise<{ url: string; parts: FormPart[] }[]> {
  const forms = await page.evaluate(
    () =>
      (window as unknown as { __e2eForms?: { url: string; parts: FormPart[] }[] })
        .__e2eForms ?? [],
  )
  return forms.filter((form) =>
    new URL(form.url).pathname.endsWith(`/external${path}`),
  )
}

/**
 * Keeps the answers of the client's backend to `POST /external<path>` (`/etl/`, `/etl/update/`)
 * from now on, in the order they come.
 */
export function recordExternal(page: Page, path: string): Response[] {
  const answers: Response[] = []
  page.on('response', (response) => {
    if (
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname.endsWith(`/external${path}`)
    )
      answers.push(response)
  })
  return answers
}

/**
 * The data of an answer of the ETL, as the app takes it: inside `data` when it comes with a
 * warning, the answer itself otherwise. Its `__metadata__` (what came from the database) apart.
 */
export async function etlAnswer(response: Response): Promise<{
  data: Record<string, unknown>
  metadata: { tables_from_db?: string[]; parameters_from_db?: string[] } | null
  warning: unknown
}> {
  const content = await response.json()
  const wrapped =
    content &&
    typeof content === 'object' &&
    !Array.isArray(content) &&
    content.data &&
    typeof content.data === 'object'
  const { __metadata__: metadata = null, ...data } = wrapped
    ? content.data
    : content
  return { data, metadata, warning: wrapped ? content.warning : undefined }
}

/** The load filter `key` of `schema` takes its options from a master table (`join_from`). */
export function filterFromTable(
  deployment: Pick<Deployment, 'frontendConfig'>,
  schema: string,
  key: string,
): boolean {
  return !!deployment.frontendConfig?.etl?.[schema]?.query?.properties?.[key]
    ?.join_from
}

/**
 * Gives the load filter `key` the value `value`, as the user does: types it, or picks it. A choice
 * is picked by the text it shows (an option fed by a master table shows a column of its row, not
 * its id); yes and no for true and false.
 */
export async function setLoadFilter(
  page: Page,
  key: string,
  value: FilterValue,
): Promise<void> {
  const field = page.getByTestId(`load-filter-${key}`)
  await expect(field, `the page asks for the load filter "${key}"`).toBeVisible()
  const select = field.locator('select')
  const several = field.locator('button.core-multi-select')
  if (await several.count()) {
    await several.click()
    for (const one of [value].flat())
      await page
        .getByRole('menuitemcheckbox', { name: String(one), exact: true })
        .click()
    await page.keyboard.press('Escape')
  } else if (await select.count()) {
    // The options go by their place (`value` is its index): true and false are the first two.
    await select.selectOption(
      typeof value === 'boolean'
        ? value
          ? '0'
          : '1'
        : { label: String(value) },
    )
  } else {
    const input = field.locator('input').first()
    await input.fill(String(value))
    await input.blur()
  }
}

/** A load filter's value as it goes in the form: a list as its items separated by commas. */
export const formValue = (value: FilterValue): string =>
  Array.isArray(value) ? value.join(',') : String(value)

/** Where the data card says the table on screen comes from (`database`, `file`, `edited`…). */
export const tableOrigin = (page: Page) =>
  page
    .getByTestId('data-card')
    .locator('[data-testid="table-source-origin"]:visible')

/**
 * Each table of `data` shows in the data card with its rows. With `review` (the ETL's review on:
 * the tables it says came from the database, and the DAG's instance schema), each says where it
 * came from, the database or the files, and a table of one record shows a row per field.
 */
export async function expectDataShown(
  page: Page,
  data: Record<string, unknown>,
  review: { fromDb: string[]; schema: JsonSchema } | null = null,
): Promise<void> {
  for (const [key, value] of Object.entries(data)) {
    await openReviewTable(page, key)
    const record = !!value && typeof value === 'object' && !Array.isArray(value)
    const rows =
      review && record
        ? fieldRows(
            value as Record<string, unknown>,
            review.schema.properties?.[key],
          )
        : rowsOnScreen(value)
    await expect(
      reviewTable(page),
      `"${key}" shows the rows the ETL gave`,
    ).toHaveAttribute('data-rows', String(rows))
    const fromDb = review?.fromDb
    if (fromDb)
      await expect(
        tableOrigin(page),
        `"${key}" says it came from ${fromDb.includes(key) ? 'the database' : 'the files'}`,
      ).toHaveAttribute(
        'data-variant',
        fromDb.includes(key) ? 'database' : 'file',
      )
  }
}

/**
 * Each table of `data` is the same in `saved` (what the backend has): its rows, or its fields.
 * Only what the ETL gave: the app adds nothing the backend keeps but the defaults of its schema.
 */
export function expectSameData(
  saved: Record<string, unknown>,
  data: Record<string, unknown>,
  what: string,
): void {
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value))
      expect(saved[key], `${what}: "${key}" has its rows`).toEqual(value)
    else if (value && typeof value === 'object')
      expect(saved[key], `${what}: "${key}" has its fields`).toMatchObject(
        value as Record<string, unknown>,
      )
  }
}
