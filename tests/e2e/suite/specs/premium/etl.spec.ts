/**
 * The client's ETL (premium module `etl` of cornflow-ui-enterprise) on core's create-execution
 * page, where the app has it on. In both modes, as each only makes an `[e2e]` execution, deleted at
 * the end:
 *
 * - the files of the UAT file (`premium.etl.files`), with the load filters
 *   (`premium.etl.preEtlParams`), go to the ETL; the data shown, and the execution launched, are
 *   what it answered;
 * - with no file (`etl.enableLoadFromDb`), the data comes from the database through the ETL;
 * - with its review (`etl.enableEtlMetadataAndReview`), each table says where it came from, a table
 *   switched to the other origin goes so to the backend, and the execution gets what it answers.
 *
 * What the ETL got and answered is read from the page's own requests: the suite does not call it.
 */
import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '../../harness/fixtures'
import type { CornflowApi } from '../../harness/cornflowApi'
import {
  launchAndWait,
  loadButton,
  loadDataFiles,
  nameExecution,
  openCreateExecution,
  setParameter,
} from '../../harness/createExecution'
import { openReviewTable } from '../../harness/editData'
import {
  etlAnswer,
  expectDataShown,
  expectSameData,
  filterFromTable,
  formValue,
  recordExternal,
  recordForms,
  sentForms,
  setLoadFilter,
  tableOrigin,
  type FormPart,
} from '../../harness/etl'
import { premiumModule } from '../../harness/premium'
import { parametersFor, type Deployment } from '../../harness/run'
import { executionTimeout } from '../../harness/timing'
import type { FilterValue, Uat } from '../../harness/uat'

/**
 * Gives the load filters the values of the UAT file. Skips when it leaves out one the backend
 * requires: without it, the page does not load.
 */
async function giveLoadFilters(
  page: Page,
  deployment: Deployment,
  schema: string,
  values: Record<string, FilterValue>,
): Promise<void> {
  const query = deployment.frontendConfig?.etl?.[schema]?.query
  const required: string[] = Array.isArray(query?.required)
    ? query.required
    : []
  const missing = required.filter((key) => !(key in values))
  test.skip(
    missing.length > 0,
    `the UAT file gives no value for the required load filters ${missing.join(', ')} ` +
      `of ${schema} (premium.etl.preEtlParams)`,
  )
  for (const [key, value] of Object.entries(values))
    await setLoadFilter(page, key, value)
}

/** The ETL got the load filters, and the DAG when it has to be told. */
function expectSentFilters(
  form: { url: string; parts: FormPart[] },
  deployment: Deployment,
  schema: string,
  values: Record<string, FilterValue>,
): void {
  const etl = parametersFor(deployment, schema).etl ?? {}
  expect(
    new URL(form.url).searchParams.get('schema'),
    'the DAG goes with the call when it has to (etl.sendSchema, or several DAGs)',
  ).toBe(etl.sendSchema || deployment.schemas.length > 1 ? schema : null)
  const fields = form.parts.filter((part) => part.filename === undefined)
  for (const [key, value] of Object.entries(values)) {
    const sent = fields.find((field) => field.name === key)?.value
    // An option of a master table goes as its row's id, which the UAT file does not give.
    if (filterFromTable(deployment, schema, key))
      expect(sent, `the load filter ${key} goes to the ETL`).toBeTruthy()
    else
      expect(sent, `the load filter ${key} goes to the ETL`).toBe(
        formValue(value),
      )
  }
}

/** Waits for the data card to end loading; it has to end loaded. */
async function expectLoaded(page: Page): Promise<void> {
  const card = page.getByTestId('data-card')
  await expect(card).toHaveAttribute('data-load-status', /^(loaded|error)$/, {
    timeout: 60_000,
  })
  const errors = page.getByTestId('data-card-errors')
  expect(
    await card.getAttribute('data-load-status'),
    `the data loads${(await errors.count()) ? `: ${await errors.innerText()}` : ''}`,
  ).toBe('loaded')
}

/** The ETL's warning, when it gave one, shows over the data; none otherwise. */
async function expectWarning(page: Page, warning: unknown): Promise<void> {
  const shown = page.getByTestId('data-card-warning')
  if (warning) await expect(shown, 'the warning of the ETL shows').toBeVisible()
  else await expect(shown).toHaveCount(0)
}

/**
 * What the data card shows of the ETL's review, when it shows it (its metadata given): the tables
 * from the database, and the DAG's instance schema the tables of one record are listed with.
 */
async function reviewOf(
  api: CornflowApi,
  schema: string,
  metadata: { tables_from_db?: string[] } | null,
) {
  return metadata
    ? {
        fromDb: metadata.tables_from_db ?? [],
        schema: await api.instanceSchema(schema),
      }
    : null
}

/** Names the execution, sets the UAT config and launches it; returns its instance as saved. */
async function launch(
  page: Page,
  api: CornflowApi,
  uat: Uat,
  schema: string,
  label: string,
) {
  const name = api.name(label)
  await nameExecution(page, name)
  const config = uat.schemas[schema].config
  for (const [key, value] of Object.entries(config))
    await setParameter(page, key, value)
  await launchAndWait(page, executionTimeout(config))
  const execution = await api.findExecution(name)
  expect(execution, `an execution called "${name}" was created`).not.toBeNull()
  return (await api.instanceData(execution!.instanceId)).data ?? {}
}

test.describe('ETL', () => {
  let schema = ''

  test.beforeEach(async ({ page, deployment }) => {
    schema = deployment.schemas[0]
    const module = premiumModule(deployment, 'etl', schema)
    test.skip(!module.active, module.reason)
    test.skip(
      !(await openCreateExecution(page)),
      "the app has its own create-execution flow instead of core's page",
    )
  })

  test('the files, with the load filters, go to the ETL: the data shown, and the execution launched, are what it answered', async ({
    page,
    api,
    uat,
    deployment,
  }) => {
    const given = uat.schemas[schema].premium.etl
    test.skip(
      !given?.files.length,
      `the UAT file gives no files for the ETL of ${schema} (premium.etl.files)`,
    )
    const { files, preEtlParams } = given!
    const etl = parametersFor(deployment, schema).etl ?? {}
    const loads = recordExternal(page, '/etl/')
    const updates = recordExternal(page, '/etl/update/')
    await recordForms(page)

    await giveLoadFilters(page, deployment, schema, preEtlParams)
    await loadDataFiles(page, files)
    await expectLoaded(page)
    expect(loads, 'the files go to the ETL once').toHaveLength(1)
    const [load] = loads
    const [form] = await sentForms(page, '/etl/')
    expect(
      form.parts
        .filter((part) => part.name === 'files')
        .map((part) => part.filename),
      'the files go to the ETL',
    ).toEqual(
      etl.sendInstanceFilesAsZip
        ? ['instance.zip']
        : files.map((file) => path.basename(file)),
    )
    expectSentFilters(form, deployment, schema, preEtlParams)

    const answer = await etlAnswer(load)
    const review = !!etl.enableEtlMetadataAndReview && !!answer.metadata
    await expectDataShown(
      page,
      answer.data,
      await reviewOf(api, schema, review ? answer.metadata : null),
    )
    await expectWarning(page, answer.warning)

    const saved = await launch(page, api, uat, schema, 'etl files')
    // With the review, the launch sends it first, and the data is what that answers.
    expect(
      updates,
      review ? 'the review goes to the ETL before the launch' : 'no review',
    ).toHaveLength(review ? 1 : 0)
    expectSameData(
      saved,
      review ? (await etlAnswer(updates[0])).data : answer.data,
      'the execution has the data the ETL gave',
    )
  })

  test('with no file, the data comes from the database through the ETL, with the load filters', async ({
    page,
    api,
    uat,
    deployment,
  }) => {
    const etl = parametersFor(deployment, schema).etl ?? {}
    test.skip(
      !(etl.useEtlBackend && etl.enableLoadFromDb),
      'the data does not come from the database here (etl.useEtlBackend and etl.enableLoadFromDb)',
    )
    const preEtlParams = uat.schemas[schema].premium.etl?.preEtlParams ?? {}
    const loads = recordExternal(page, '/etl/')
    await recordForms(page)

    await giveLoadFilters(page, deployment, schema, preEtlParams)
    await loadButton(page).click()
    await expectLoaded(page)
    expect(loads, 'the ETL is called once').toHaveLength(1)
    const [load] = loads
    const [form] = await sentForms(page, '/etl/')
    expect(
      form.parts.filter((part) => part.filename !== undefined),
      'no file goes',
    ).toEqual([])
    expectSentFilters(form, deployment, schema, preEtlParams)

    const answer = await etlAnswer(load)
    await expectDataShown(
      page,
      answer.data,
      await reviewOf(
        api,
        schema,
        etl.enableEtlMetadataAndReview ? answer.metadata : null,
      ),
    )
    await expectWarning(page, answer.warning)
  })

  test('with its review, a table switched to the other origin goes so to the ETL, and the execution gets what it answers', async ({
    page,
    api,
    uat,
    deployment,
  }) => {
    const etl = parametersFor(deployment, schema).etl ?? {}
    test.skip(
      !etl.enableEtlMetadataAndReview,
      'the ETL has no review here (etl.enableEtlMetadataAndReview)',
    )
    const given = uat.schemas[schema].premium.etl
    const fromDatabase = !!(etl.useEtlBackend && etl.enableLoadFromDb)
    test.skip(
      !fromDatabase && !given?.files.length,
      `the data comes neither from the database nor from files of the UAT file (premium.etl.files) for ${schema}`,
    )
    const loads = recordExternal(page, '/etl/')
    const updates = recordExternal(page, '/etl/update/')

    // From the database when it can, from the files otherwise.
    await giveLoadFilters(page, deployment, schema, given?.preEtlParams ?? {})
    if (fromDatabase) await loadButton(page).click()
    else await loadDataFiles(page, given!.files)
    await expectLoaded(page)
    const answer = await etlAnswer(loads[0])
    test.skip(
      !answer.metadata,
      'the ETL answered without the metadata of the review (__metadata__)',
    )
    const fromDb = answer.metadata!.tables_from_db ?? []

    // A table of rows, switched to the other origin.
    const key = Object.keys(answer.data).find((table) =>
      Array.isArray(answer.data[table]),
    )
    test.skip(!key, 'the ETL gave no table of rows')
    await openReviewTable(page, key!)
    const database = fromDb.includes(key!)
    const choice = tableOrigin(page).getByTestId('table-source-choice')
    // From the database: kept as it is ("static") instead of updated; from a file: from the database.
    const other = choice.locator(
      `[role="radio"][data-value="${database ? 'static' : 'database'}"]`,
    )
    await other.click()
    await expect(other).toHaveAttribute('aria-checked', 'true')

    const saved = await launch(page, api, uat, schema, 'etl review')
    expect(updates, 'the review goes to the ETL before the launch').toHaveLength(
      1,
    )
    const sent = JSON.parse(updates[0].request().postData() ?? '{}')
    expect(
      sent.initial_data?.__metadata__,
      'with the metadata the ETL gave',
    ).toEqual(answer.metadata)
    expectSameData(sent.data ?? {}, answer.data, 'the data goes as it loaded')
    for (const table of Object.keys(answer.data)) {
      // Fixed (true): kept as it is; false: from the database again.
      const fixed = table === key ? database : !fromDb.includes(table)
      expect(
        sent.additional_metadata?.tables?.[table],
        `"${table}" goes ${fixed ? 'as it is' : 'to be taken from the database again'}`,
      ).toBe(fixed)
    }
    expectSameData(
      saved,
      (await etlAnswer(updates[0])).data,
      'the execution has the data the review gave',
    )
  })
})
