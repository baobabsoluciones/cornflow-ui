/**
 * The data of a new execution compared with the master tables (`enableMasterTableMatching`): a
 * table of the data that stands for a master table (frontend automation) says, over it, whether it
 * is as the master has it, and how many rows it has that the master does not, the master has that
 * it does not, and are changed; "Compare" shows them.
 *
 * The data is the UAT file's valid dataset with that table made from the master's own rows, as the
 * backend gives them now: the same, or with one of them left out and one of the test's own added.
 * Nothing is written to the master: "use the master's data" changes only the data on screen.
 */
import fs from 'node:fs'
import type { Page } from '@playwright/test'
import { test, expect } from '../../harness/fixtures'
import type { CornflowApi, JsonSchema } from '../../harness/cornflowApi'
import { loadDataFile, openCreateExecution } from '../../harness/createExecution'
import { openReviewTable, reviewTable } from '../../harness/editData'
import {
  backendList,
  liveMasterData,
  masterTableFor,
} from '../../harness/masterData'
import { parametersFor, type Deployment, type MasterTable } from '../../harness/run'
import { readDataset, type Uat } from '../../harness/uat'

type Row = Record<string, unknown>

/** The bar over the table on screen that compares it with its master table. */
const masterStrip = (page: Page) =>
  page.getByTestId('data-card').getByTestId('table-source-master')

/** A column the test can write a text of its own in: a free text, with no list of values. */
const freeText = (property: JsonSchema | undefined) =>
  property?.type === 'string' &&
  !property.enum &&
  !property.format &&
  !property.pattern &&
  !property.choices

interface Matched {
  /** The data table, and the master table it is compared with. */
  key: string
  master: MasterTable
  /** The dataset, and the master's rows as the data table has them (its columns only). */
  data: Record<string, unknown>
  rows: Row[]
  /** The columns of a row of the data table. */
  columns: Record<string, JsonSchema>
}

/**
 * A table of the valid dataset that stands for a master table, with the master's rows. Skips
 * when there is none, or the master gives its rows a page at a time (then the page's are not all).
 */
async function matchedTable(
  page: Page,
  api: CornflowApi,
  uat: Uat,
  deployment: Deployment,
  schema: string,
): Promise<Matched> {
  const data = readDataset(uat, schema, 'valid') as Record<string, unknown> | null
  test.skip(!data, `the UAT file has no valid dataset for ${schema}`)
  const masterData = await liveMasterData(page)
  const tables = (await api.instanceSchema(schema)).properties ?? {}
  const found = Object.keys(data!)
    .filter((key) => Array.isArray(data![key]))
    .map((key) => ({ key, match: masterTableFor(masterData, key) }))
    .find(({ match }) => match?.[1].operations.get_list)
  test.skip(
    !found,
    `no table of the valid dataset of ${schema} stands for a master table with a list`,
  )
  const { key, match } = found!
  const master = match![1]
  const list = await backendList(page, deployment, master, schema)
  test.skip(
    list.paged,
    `the master table of "${key}" is given a page at a time: its rows are not all at once`,
  )
  const columns = tables[key]?.items?.properties ?? {}
  // The master's rows, with the columns the data table has: the comparison looks only at them.
  const rows = list.items.map((item) =>
    Object.fromEntries(
      Object.keys(columns)
        .filter((column) => column in item)
        .map((column) => [column, item[column]]),
    ),
  )
  return { key, master, data: data!, rows, columns }
}

/** The dataset with the table `key` as `rows`, written for the test and loaded. */
async function loadWith(
  page: Page,
  { key, data }: Matched,
  rows: Row[],
): Promise<void> {
  const file = test.info().outputPath('data.json')
  fs.writeFileSync(file, JSON.stringify({ ...data, [key]: rows }))
  expect(await loadDataFile(page, file), 'the data loads').toBe('loaded')
}

/**
 * The master's rows with the last one left out and one of the test's own added: a copy of the
 * first with `marker` in each free text. Skips when there are not two rows, or no free text to
 * tell the new one by.
 */
function oneOutOneIn(
  { key, rows, columns }: Matched,
  marker: string,
): Row[] {
  test.skip(
    rows.length < 2,
    `the master table of "${key}" has fewer than two rows to leave one out`,
  )
  const texts = Object.keys(columns).filter(
    (column) => freeText(columns[column]) && column in rows[0],
  )
  test.skip(!texts.length, `"${key}" has no free text to tell a new row by`)
  const added = {
    ...rows[0],
    ...Object.fromEntries(texts.map((column) => [column, marker])),
  }
  return [...rows.slice(0, -1), added]
}

/** The counts the bar shows, by kind; a kind it does not show has none. */
async function expectPills(
  page: Page,
  counts: { added: number; removed: number; modified: number },
): Promise<void> {
  const strip = masterStrip(page)
  await expect(strip, 'the comparison with the master is done').toHaveAttribute(
    'data-state',
    'ready',
  )
  const identical = !counts.added && !counts.removed && !counts.modified
  await expect(
    strip.getByTestId('table-source-pill-identical'),
    identical ? 'it is as the master has it' : 'it differs from the master',
  ).toHaveCount(identical ? 1 : 0)
  for (const [kind, count] of Object.entries(counts)) {
    const pill = strip.getByTestId(`table-source-pill-${kind}`)
    if (count)
      await expect(pill, `${count} ${kind}`).toHaveAttribute(
        'data-count',
        String(count),
      )
    else await expect(pill, `none ${kind}`).toHaveCount(0)
  }
}

test.describe('create execution: data compared with the master tables', () => {
  let schema = ''

  test.beforeEach(async ({ page, deployment }) => {
    schema = deployment.schemas[0]
    test.skip(
      parametersFor(deployment, schema).enableMasterTableMatching === false,
      'enableMasterTableMatching is off: the data is not compared with the master tables',
    )
    test.skip(
      !(await openCreateExecution(page)),
      "the app has its own create-execution flow instead of core's page",
    )
  })

  test('a table as the master has it says so, and only the tables that stand for a master are compared', async ({
    page,
    api,
    uat,
    deployment,
  }) => {
    const matched = await matchedTable(page, api, uat, deployment, schema)
    await loadWith(page, matched, matched.rows)

    await openReviewTable(page, matched.key)
    await expectPills(page, { added: 0, removed: 0, modified: 0 })
    const masterData = await liveMasterData(page)
    for (const other of Object.keys(matched.data)) {
      if (other === matched.key || masterTableFor(masterData, other)) continue
      await openReviewTable(page, other)
      await expect(
        masterStrip(page),
        `"${other}" stands for no master table`,
      ).toHaveCount(0)
    }
  })

  test('a row the master does not have and one it has left out: the bar and "Compare" count them, and nothing changes in the master', async ({
    page,
    api,
    uat,
    deployment,
  }) => {
    const matched = await matchedTable(page, api, uat, deployment, schema)
    await loadWith(page, matched, oneOutOneIn(matched, api.name('row')))

    await openReviewTable(page, matched.key)
    await expectPills(page, { added: 1, removed: 1, modified: 0 })
    await masterStrip(page).getByTestId('table-source-compare').click()
    const comparison = page.getByTestId('data-comparison')
    await expect(comparison).toBeVisible()
    const expected = {
      added: 1,
      removed: 1,
      modified: 0,
      identical: matched.rows.length - 1,
    }
    for (const [bucket, count] of Object.entries(expected))
      await expect(
        comparison.getByTestId(`comparison-card-${bucket}`),
        `"Compare" counts ${count} ${bucket}`,
      ).toHaveAttribute('data-count', String(count))
    await page.keyboard.press('Escape')
    await expect(comparison).toBeHidden()

    expect(
      (await backendList(page, deployment, matched.master, schema)).rows,
      'the master has the same rows',
    ).toBe(matched.rows.length)
  })

  test("using the master's data puts its rows in the table on screen, and not the other way round", async ({
    page,
    api,
    uat,
    deployment,
  }) => {
    const matched = await matchedTable(page, api, uat, deployment, schema)
    await loadWith(page, matched, oneOutOneIn(matched, api.name('row')))
    await openReviewTable(page, matched.key)
    await expectPills(page, { added: 1, removed: 1, modified: 0 })

    // The menu is there when it offers something: not with the review of the ETL.
    const notOffered =
      "the page does not offer to use the master's data here (not with the review of the ETL)"
    const menu = masterStrip(page).getByTestId('table-source-menu')
    test.skip(!(await menu.count()), notOffered)
    await menu.click()
    const useMaster = page.getByTestId('table-source-use-master')
    test.skip(!(await useMaster.count()), notOffered)
    await useMaster.click()
    await page.getByTestId('confirm-dialog-confirm').click()

    await expect(
      reviewTable(page),
      "the table has the master's rows",
    ).toHaveAttribute('data-rows', String(matched.rows.length))
    await expectPills(page, { added: 0, removed: 0, modified: 0 })
    expect(
      (await backendList(page, deployment, matched.master, schema)).rows,
      'the master has the same rows',
    ).toBe(matched.rows.length)
  })
})
