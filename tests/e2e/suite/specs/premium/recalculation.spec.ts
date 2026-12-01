/**
 * Replanning (premium module `recalculation` of cornflow-ui-enterprise), where the app has it on.
 *
 * - In both modes, looking only: with a plan in force the app tracks (`latestPlanConfig`), it
 *   opens with the banner that offers to replan exactly when the backend says the plan is out of
 *   date.
 * - In disposable mode only, as each makes executions and changes master data:
 *   - after master data changes (`enableRecalculationOnMasterEdit`): a row the test adds to a master
 *     table, saved, has the app ask the backend whether the plan is out of date; replanning makes
 *     an execution, checks it, and the banner says how it ended. The row is deleted afterwards.
 *     Only a row of its own: the rest of a master table is the client's.
 *   - the data of a loaded execution, edited and launched again (`enableSolutionRecalculation`):
 *     a new execution with the change, checked.
 *
 * The executions the backend makes for the user are deleted with the test's; the plan in force
 * may be left out of date, as after any change of master data.
 */
import type { Locator } from '@playwright/test'
import { test, expect } from '../../harness/fixtures'
import { visibleTable, tableKeyOf } from '../../harness/executionData'
import { solvedExecution } from '../../harness/executions'
import {
  cellOf,
  deleteRows,
  addRow,
  editableColumns,
  editCell,
  gridRows,
  openNewRow,
  openPendingReview,
  shownText,
  type CellValue,
} from '../../harness/editData'
import { loadFromHistoryRow, openHistory } from '../../harness/history'
import {
  planDialog,
  planInForce,
  planWithExecution,
} from '../../harness/latestPlan'
import {
  expectSelected,
  openExecutionView,
} from '../../harness/loadedExecutions'
import {
  backendList,
  deleteMasterRow,
  liveMasterData,
  openMasterTable,
  tablesOn,
} from '../../harness/masterData'
import { premiumModule } from '../../harness/premium'
import {
  recalculationBanner,
  recalculationEnd,
  tracksUpToDate,
} from '../../harness/recalculation'
import { parametersFor, type MasterTable } from '../../harness/run'
import { activeSchema } from '../../harness/schemas'
import { allowFor, executionTimeout } from '../../harness/timing'

/** How long a replanning may take: its execution solved, and its data checked. */
const replanningTimeout = (config: Record<string, unknown>) =>
  executionTimeout(config) + 180_000

/**
 * The values of a new row like the table's first one: the same choice, switch or number, and a
 * text of the test's own (`marker`) in every free text field, so the row is told apart and no
 * unique text repeats. Opens the row to fill in.
 */
async function rowLikeTheFirst(
  table: Locator,
  marker: string,
): Promise<Record<string, CellValue>> {
  const first = gridRows(table).first()
  const keys = await openNewRow(table)
  const newRow = table.getByTestId('data-grid-add-row')
  const values: Record<string, CellValue> = {}
  for (const key of keys) {
    const field = newRow.locator(`td[data-column="${key}"]`)
    const shown = await shownText(cellOf(first, key))
    if (await field.locator('select').count()) {
      values[key] = { raw: shown, shown }
    } else if (await field.locator('[role="switch"]').count()) {
      const on = await cellOf(first, key)
        .locator('[role="switch"]')
        .getAttribute('aria-checked')
      values[key] = { raw: on === 'true', shown }
    } else if (
      (await field.locator('input').getAttribute('inputmode')) === 'decimal'
    ) {
      // A number, typed as it shows, in the user's language.
      values[key] = { raw: 0, shown }
    } else {
      values[key] = { raw: marker, shown: marker }
    }
  }
  return values
}

/** Saves the pending changes of a master table from its review. */
async function saveChanges(table: Locator): Promise<void> {
  const page = table.page()
  const panel = await openPendingReview(page, table)
  await panel.getByTestId('pending-save').click()
  await expect(panel, 'the changes are saved').toBeHidden()
}

test.describe('replanning', () => {
  let schema = ''

  test.beforeEach(({ deployment }) => {
    schema = deployment.schemas[0]
    const module = premiumModule(deployment, 'recalculation', schema)
    test.skip(!module.active, module.reason)
  })

  test('the app opens offering to replan exactly when the backend says the plan in force is out of date', async ({
    page,
    api,
    deployment,
  }) => {
    const parameters = parametersFor(deployment, schema)
    test.skip(
      parameters.enableRecalculationOnMasterEdit !== true,
      'the banner at the start is for replanning after master data changes (enableRecalculationOnMasterEdit)',
    )
    test.skip(
      !tracksUpToDate(parameters),
      'the app does not track whether the plan in force is up to date ' +
        '(latestPlanConfig.enableLatestPlan and enableUpToDateTracking)',
    )
    const plans = premiumModule(deployment, 'latest-plan', schema)
    test.skip(!plans.active, plans.reason)
    const { plan, execution } = await planWithExecution(api, deployment, schema)

    await page.goto('/')
    await expectSelected(page, plan.executionId, execution.name)
    const banner = await recalculationBanner(page)

    if (plan.upToDate !== false) {
      await expect(banner, 'the plan in force is up to date').toHaveCount(0)
      return
    }
    await expect(banner, 'the plan in force is out of date').toHaveAttribute(
      'data-mode',
      'pending_master_replan',
    )
    await expect(
      banner.getByTestId('recalculation-banner-replan'),
    ).toBeVisible()
  })

  test('a row added to a master table: the app asks the backend whether the plan is out of date, replanning makes an execution and says how it ended, and the row is deleted', async ({
    page,
    api,
    uat,
    run,
    deployment,
  }) => {
    test.skip(
      run.mode !== 'disposable',
      'only in disposable mode: it changes master data and makes executions',
    )
    const parameters = parametersFor(deployment, schema)
    test.skip(
      parameters.enableRecalculationOnMasterEdit !== true,
      'enableRecalculationOnMasterEdit is off: master data changes do not replan',
    )
    test.skip(
      !(await planInForce(api, deployment, schema)),
      `${schema} has no plan in force to replan`,
    )
    await openHistory(page)
    const tables = tablesOn(
      await liveMasterData(page),
      await activeSchema(page),
    )
    const editable = tables.find(
      ([, table]) => table.operations.post_item && table.operations.delete_item,
    )
    test.skip(
      !editable,
      'no master table here adds and deletes rows one by one (post_item, delete_item)',
    )
    const [key, masterTable] = editable as [string, MasterTable]
    allowFor(2 * replanningTimeout(uat.schemas[schema].config) + 120_000)
    const before = await api.seen()
    const marker = api.name('row')
    const added = async () =>
      (await backendList(page, deployment, masterTable, schema)).items.filter(
        (row) => Object.values(row).includes(marker),
      )

    try {
      // The row, added and saved.
      const table = await openMasterTable(page, key)
      test.skip(
        !(await gridRows(table).count()),
        `"${key}" has no row to take the values of a new one from`,
      )
      await addRow(table, await rowLikeTheFirst(table, marker))
      await saveChanges(table)
      await expect
        .poll(async () => (await added()).length, {
          message: 'the backend has the new row',
        })
        .toBe(1)

      // The app asks the backend; when the plan is out of date, it offers to replan.
      let end = await recalculationEnd(page, 60_000)
      const banner = page.getByTestId('recalculation-banner')
      if (end === 'pending_master_replan') {
        await banner.getByTestId('recalculation-banner-replan').click()
        end = await recalculationEnd(
          page,
          replanningTimeout(uat.schemas[schema].config),
        )
      }
      expect(end, `the replanning ends: ${await banner.innerText()}`).not.toBe(
        'error',
      )
      test.info().annotations.push({
        type: 'note',
        description: `the replanning after a master data change ended as "${end}"`,
      })
      if (['ok_no_checks', 'ok_with_checks', 'negative_state'].includes(end)) {
        const made = await api.adoptExecutions(before)
        expect(made.length, 'the replanning made an execution').toBeGreaterThan(
          0,
        )
      }
      if (end === 'ok_with_checks')
        await expect(
          banner.getByTestId('recalculation-banner-set-latest'),
          'with checks, it offers to set it as the plan',
        ).toBeVisible()
      if (end === 'ok_no_checks' && (await planDialog(page).content.count())) {
        // Without checks, it asks whether to set it as the plan: not here.
        await planDialog(page).cancel.click()
        await expect(planDialog(page).content).toHaveCount(0)
      }
      await banner.getByTestId('recalculation-banner-dismiss').click()
      await expect(banner).toHaveCount(0)

      // The row, deleted as the user does.
      const index = await gridRows(table).evaluateAll(
        (rows, marker) =>
          rows.findIndex((row) => row.textContent?.includes(marker)),
        marker,
      )
      await deleteRows(table, [index])
      await saveChanges(table)
      await expect
        .poll(async () => (await added()).length, {
          message: 'the backend no longer has the row',
        })
        .toBe(0)
    } finally {
      for (const row of await added().catch(() => []))
        if (row.id != null)
          await deleteMasterRow(page, deployment, masterTable, row.id as number)
      // The backend may replan again on the deletion: what it made for the user goes as well.
      await api.adoptExecutions(before)
    }
  })

  test('the data of a loaded execution, edited and launched again: a new execution with the change, checked', async ({
    page,
    api,
    uat,
    run,
    deployment,
  }) => {
    test.skip(
      run.mode !== 'disposable',
      'only in disposable mode: the backend aligns its plan data with the new execution',
    )
    test.skip(
      parametersFor(deployment, schema).enableSolutionRecalculation !== true,
      'enableSolutionRecalculation is off: the data of an execution made only shows',
    )
    const execution = await solvedExecution(api, uat, schema, 'recalculated')
    allowFor(replanningTimeout(uat.schemas[schema].config) + 60_000)
    const before = await api.seen()
    await openHistory(page)
    await loadFromHistoryRow(page, execution.name)
    await expectSelected(page, execution.id, execution.name)
    await openExecutionView(page, 'results')
    const table = visibleTable(page)
    await expect(table).toHaveAttribute('data-status', 'ready')
    const tableKey = tableKeyOf(page.url())

    // A cell of the first row, given the value another row has in that column.
    const rows = gridRows(table)
    test.skip(
      (await rows.count()) < 2,
      `the table "${tableKey}" of the results has fewer than two rows`,
    )
    let edited: { key: string; value: CellValue } | null = null
    for (const key of await editableColumns(rows.first())) {
      const mine = await shownText(cellOf(rows.first(), key))
      const other = await shownText(cellOf(rows.nth(1), key))
      if (other && other !== mine) {
        edited = { key, value: { raw: other, shown: other } }
        break
      }
    }
    test.skip(
      !edited,
      `no column of "${tableKey}" has two different values to swap`,
    )
    const { key, value } = edited!
    await editCell(rows.first(), key, value)

    const panel = await openPendingReview(page, table)
    await panel.getByTestId('pending-save').click()
    await page.getByTestId('relaunch-launch').click()

    const end = await recalculationEnd(
      page,
      replanningTimeout(uat.schemas[schema].config),
    )
    const banner = page.getByTestId('recalculation-banner')
    expect(end, `the new execution ends: ${await banner.innerText()}`).not.toBe(
      'error',
    )
    const [made] = await api.adoptExecutions(before)
    expect(made, 'a new execution is made').toBeDefined()
    expect(made.name, 'named after the one edited').toContain(execution.name)
    const { data } = await api.executionData(made.id)
    const first = (
      data?.[tableKey] as Record<string, unknown>[] | undefined
    )?.[0]
    expect(
      String(first?.[key]),
      `the new execution has the change in "${tableKey}"`,
    ).toBe(value.shown)
  })
})
