/**
 * The plan in force (premium module `latest-plan` of cornflow-ui-enterprise), where the app has it
 * on: the execution the client's backend keeps as the plan of the DAG, loaded when the app opens.
 *
 * In both modes the tests only look, at what the backend says: the banner when there is no plan;
 * with one, its tab, its mark in the history and its data; and the dialog that asks before setting
 * an execution as the plan, cancelled. Setting another execution as the plan changes it for every
 * user of the DAG, so it is tested only in disposable mode, and only where there is a plan to put
 * back afterwards: the backend has no way to leave none.
 *
 * The plan is loaded for the users who see its execution; for the others (a planner who only sees
 * their own executions, another's plan) the tests of a plan skip, saying so.
 */
import { test, expect } from '../../harness/fixtures'
import { solvedExecution } from '../../harness/executions'
import {
  findInHistory,
  HISTORY,
  loadFromHistoryRow,
  openHistory,
  skipOwnList,
} from '../../harness/history'
import {
  canBePlan,
  expectStar,
  historyAround,
  planButton,
  planDialog,
  planInForce,
  planWithExecution,
  starInTab,
} from '../../harness/latestPlan'
import {
  executionTab,
  executionViewCount,
  expectSelected,
  openExecutionView,
} from '../../harness/loadedExecutions'
import { appBanner, externalSchema, premiumModule } from '../../harness/premium'
import { credentials, parametersFor } from '../../harness/run'
import { recordToasts } from '../../harness/toasts'

test.describe('plan in force', () => {
  let schema = ''

  test.beforeEach(({ deployment }) => {
    schema = deployment.schemas[0]
    const module = premiumModule(deployment, 'latest-plan', schema)
    test.skip(!module.active, module.reason)
  })

  test('without one, a banner says so, takes to the history and can be dismissed; with one, there is no banner', async ({
    page,
    api,
    deployment,
  }) => {
    const plan = await planInForce(api, deployment, schema)
    await page.goto('/')
    const banner = await appBanner(page, 'latest-plan-banner')

    if (plan) {
      await expect(banner, `${schema} has a plan in force`).toHaveCount(0)
      return
    }
    await expect(banner, `${schema} has no plan in force`).toBeVisible()
    await banner.getByTestId('latest-plan-banner-history').click()
    await page.waitForURL((url) => url.href.endsWith(HISTORY))
    await expect(banner, 'it stays while there is none').toBeVisible()
    await banner.getByTestId('latest-plan-banner-dismiss').click()
    await expect(banner).toHaveCount(0)
  })

  test.describe('with one', () => {
    test('it opens with the app: its tab, selected and with the star, and its button says it is the plan', async ({
      page,
      api,
      deployment,
    }) => {
      const { plan, execution } = await planWithExecution(
        api,
        deployment,
        schema,
      )

      await page.goto('/')

      await expectSelected(page, plan.executionId, execution.name)
      await expectStar(
        executionTab(page, plan.executionId),
        starInTab(parametersFor(deployment, schema)),
        'the tab of the plan',
      )
      if (canBePlan(execution.state))
        await expect(planButton(page)).toHaveAttribute('data-current', 'true')
    })

    test('the history marks it, in its row and in its detail, which does not offer to set it again', async ({
      page,
      api,
      deployment,
    }) => {
      skipOwnList(deployment, schema)
      const { plan, execution } = await planWithExecution(
        api,
        deployment,
        schema,
      )

      await openHistory(page)
      await historyAround(page, execution.createdAt)
      // A plan's name may repeat (a plan a week): its row is the one of its execution.
      const row = await findInHistory(page, execution.name, plan.executionId)

      await expect(row.getByTestId('history-row-current-plan')).toBeVisible()
      await row.click()
      const detail = page.getByTestId('history-detail')
      await expect(detail).toContainText(execution.name)
      await expect(
        detail.getByTestId('history-detail-current-plan'),
      ).toBeVisible()
      await expect(
        detail.getByTestId('history-detail-set-current'),
      ).toHaveCount(0)
    })

    test('its input data and its results open, each page headed by its summary', async ({
      page,
      api,
      deployment,
    }) => {
      const { plan, execution } = await planWithExecution(
        api,
        deployment,
        schema,
      )
      await page.goto('/')
      await expectSelected(page, plan.executionId, execution.name)

      for (const group of ['input-data', 'results'] as const) {
        const pages = await executionViewCount(page, group)
        for (let index = 0; index < pages; index++) {
          const route = await openExecutionView(page, group, index)
          await expect(
            page.getByTestId('execution-summary'),
            `${route} of the plan is headed by its summary`,
          ).toContainText(execution.name)
        }
      }
    })
  })

  test('the button over the data of an execution that is not the plan asks first, naming it; cancelled, the plan stays', async ({
    page,
    api,
    uat,
    deployment,
  }) => {
    const before = await planInForce(api, deployment, schema)
    const candidate = await solvedExecution(api, uat, schema, 'plan button')
    test.skip(
      !canBePlan(candidate.state),
      `an execution in state ${candidate.state} cannot be set as the plan`,
    )
    // The dialog names the plan it would replace when the page has it loaded: when the user sees it.
    const replaced = before && (await api.execution(before.executionId))

    await openHistory(page)
    await loadFromHistoryRow(page, candidate.name)
    await expectSelected(page, candidate.id, candidate.name)

    await expect(planButton(page)).toHaveAttribute('data-current', 'false')
    await planButton(page).click()
    const dialog = planDialog(page)
    await expect(dialog.execution).toHaveText(candidate.name)
    if (replaced) await expect(dialog.replaces).toContainText(replaced.name)
    else await expect(dialog.replaces).toHaveCount(0)
    await dialog.cancel.click()

    await expect(dialog.content).toHaveCount(0)
    expect(
      (await api.latestPlan(externalSchema(deployment, schema)))?.executionId,
      'cancelled, the plan stays',
    ).toBe(before?.executionId)
    await expect(planButton(page)).toHaveAttribute('data-current', 'false')
  })

  test('another execution set as the plan from its detail in the history: cancelled, the plan stays; confirmed, the backend, its tab and the history have it', async ({
    page,
    api,
    uat,
    run,
    deployment,
  }) => {
    test.skip(
      run.mode !== 'disposable',
      'only in disposable mode: the plan in force is the same for every user of the DAG',
    )
    skipOwnList(deployment, schema)
    const dag = externalSchema(deployment, schema)
    const previous = await planInForce(api, deployment, schema)
    test.skip(
      !previous,
      `${schema} has no plan in force to put back afterwards, and the backend has no way to leave none`,
    )
    // The plan there was may be an execution the test user does not see: the run's user, an
    // admin in disposable mode, puts it back.
    const { username, password, totpSecret } = credentials()
    const admin = await api.signedInAs(username, password, totpSecret)
    const candidate = await solvedExecution(api, uat, schema, 'plan in force')
    const star = starInTab(parametersFor(deployment, schema))

    try {
      const toasts = await recordToasts(page)
      await openHistory(page)
      const row = await findInHistory(page, candidate.name)
      await row.click()
      const detail = page.getByTestId('history-detail')
      await expect(detail).toContainText(candidate.name)
      const setCurrent = detail.getByTestId('history-detail-set-current')

      await setCurrent.click()
      let dialog = planDialog(page)
      await expect(dialog.execution).toHaveText(candidate.name)
      await dialog.cancel.click()
      await expect(dialog.content).toHaveCount(0)
      expect(
        (await api.latestPlan(dag))?.executionId,
        'cancelled, the plan stays',
      ).toBe(previous!.executionId)
      await expect(row.getByTestId('history-row-current-plan')).toHaveCount(0)

      await setCurrent.click()
      dialog = planDialog(page)
      await expect(dialog.execution).toHaveText(candidate.name)
      await dialog.confirm.click()
      await expect(dialog.content).toHaveCount(0)

      await expect
        .poll(async () => (await api.latestPlan(dag))?.executionId, {
          message: 'the backend has it as the plan',
        })
        .toBe(candidate.id)
      await expect
        .poll(() => toasts.map((toast) => toast.kind))
        .toContain('success')
      await expect(row.getByTestId('history-row-current-plan')).toBeVisible()
      await expect(
        detail.getByTestId('history-detail-current-plan'),
      ).toBeVisible()
      await expect(setCurrent, 'it is not offered again').toHaveCount(0)
      // Set as the plan, the app loads it and selects it.
      await expect(executionTab(page, candidate.id)).toHaveAttribute(
        'aria-selected',
        'true',
      )
      await expectStar(
        executionTab(page, candidate.id),
        star,
        'the tab of the new plan',
      )
      const replacedTab = executionTab(page, previous!.executionId)
      if (await replacedTab.count())
        await expectStar(replacedTab, false, 'the tab of the plan it replaced')
    } finally {
      await admin.setLatestPlan(previous!.executionId, dag)
    }
  })
})
