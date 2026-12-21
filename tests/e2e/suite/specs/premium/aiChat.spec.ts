/**
 * The AI assistant (premium module `ai-chat` of cornflow-ui-enterprise), where the app has it on.
 * In both modes:
 *
 * - it is for the roles of `aiChat.roles` (every one when it names none): they open it from the
 *   side menu; the others have neither the entry nor the page;
 * - the question of the UAT file (`premium.aiChat.question`) is answered in full, streamed, with
 *   no error, and the backend keeps the conversation, deleted at the end. Only when the file gives
 *   one: each run asks the assistant's model, which costs;
 * - a failure of its backend shows as such, and the assistant can be used again;
 * - on a new execution with data, it suggests what to ask; closed, the suggestions stay closed.
 */
import { test, expect } from '../../harness/fixtures'
import { simulatedFailure } from '../../harness/appErrors'
import { asUser } from '../../harness/contextChecks'
import {
  loadDataset,
  openCreateExecution,
} from '../../harness/createExecution'
import { goToRoute } from '../../harness/navigation'
import { CHAT_ROUTE, openChat, premiumModule } from '../../harness/premium'
import {
  parametersFor,
  readSessionStorage,
  roleSessions,
} from '../../harness/run'
import { allowFor } from '../../harness/timing'

/** How long an answer of the assistant's model may take. */
const ANSWER_TIMEOUT = 180_000

test.describe('AI assistant', () => {
  let schema = ''

  test.beforeEach(({ deployment }) => {
    schema = deployment.schemas[0]
    const module = premiumModule(deployment, 'ai-chat', schema)
    test.skip(!module.active, module.reason)
  })

  test('it is for the roles of aiChat.roles: they open it from the side menu, the others have neither the entry nor the page', async ({
    browser,
    run,
    deployment,
  }) => {
    const allowed: string[] = parametersFor(deployment, schema).aiChat?.roles ?? []
    for (const session of roleSessions(run)) {
      await test.step(`the user of ${session.name}`, async () => {
        await asUser(browser, deployment, session.name, async (page) => {
          const roles: string[] = JSON.parse(
            readSessionStorage(session.name).userRoles ?? '[]',
          )
          const mayChat =
            !allowed.length || roles.some((role) => allowed.includes(role))
          const entry = page
            .getByTestId('app-drawer')
            .locator(`a[href$="${CHAT_ROUTE}"]`)
          if (!mayChat) {
            await expect(entry, `${session.name} has no entry`).toHaveCount(0)
            await goToRoute(page, CHAT_ROUTE)
            await expect(
              page.getByTestId('ai-chat-root'),
              `${session.name} cannot open the page`,
            ).toHaveCount(0)
            return
          }
          if (!(await entry.count())) {
            // The backend decides too, from the user's Cornflow roles (`/agent/capabilities/`).
            test.info().annotations.push({
              type: 'note',
              description: `the backend does not let ${session.name} chat`,
            })
            return
          }
          await openChat(page)
          await expect(page.getByTestId('ai-chat-root')).toBeVisible()
          await expect(page.getByTestId('chat-input')).toBeEditable()
        })
      })
    }
  })

  test('a question is answered in full, streamed, with no error, and its backend keeps the conversation', async ({
    page,
    api,
    uat,
  }) => {
    const question = uat.schemas[schema].premium.aiChat?.question
    test.skip(
      !question,
      `the UAT file gives no question for the assistant (premium.aiChat.question): each asks its model, which costs`,
    )
    allowFor(ANSWER_TIMEOUT + 60_000)
    const before = await api.seenChats()
    await openChat(page)

    await page.getByTestId('chat-input').fill(question!)
    await page.getByTestId('send-btn').click()
    const thread = page.getByTestId('chat-thread')
    await expect(
      thread.locator('[data-role="user"]').last(),
      'the question shows',
    ).toContainText(question!)
    const answer = thread.getByTestId('assistant-message').last()
    await expect(answer, 'an answer comes').toBeVisible({ timeout: ANSWER_TIMEOUT })
    // While it streams, the composer offers to stop it; once it ends, to send again.
    await expect(page.getByTestId('stop-btn'), 'the answer ends').toHaveCount(0, {
      timeout: ANSWER_TIMEOUT,
    })
    await expect(page.getByTestId('send-btn')).toBeVisible()
    await expect(page.getByTestId('chat-error'), 'with no error').toHaveCount(0)
    expect(
      (await answer.innerText()).trim(),
      'the answer has a text',
    ).not.toBe('')

    await expect
      .poll(async () => (await api.adoptChats(before)).length, {
        message: 'the backend keeps the conversation',
      })
      .toBe(1)
    const [kept] = (await api.chats()).filter(({ id }) => !before.has(id))
    expect(
      kept.messageCount,
      'with the question and its answer',
    ).toBeGreaterThanOrEqual(2)
  })

  test('a failure of its backend shows as such, and the assistant can be used again', async ({
    page,
    api,
  }) => {
    const before = await api.seenChats()
    await openChat(page)
    // The backend's chat answers with a failure: the question never reaches the model.
    const failure = '[e2e] the assistant failed on purpose'
    await page.route('**/enterprise/agent/chat/', (route) =>
      route.fulfill(simulatedFailure(500, { error: failure })),
    )

    await page.getByTestId('chat-input').fill(api.name('question'))
    await page.getByTestId('send-btn').click()
    const error = page.getByTestId('chat-error')
    await expect(error, 'the failure shows').toBeVisible()
    await expect(
      error.getByTestId('chat-error-text'),
      "with the backend's message",
    ).toContainText(failure)
    await expect(
      page.getByTestId('assistant-message'),
      'and no answer',
    ).toHaveCount(0)

    await page.unroute('**/enterprise/agent/chat/')
    await error.getByTestId('chat-error-dismiss').click()
    await expect(error).toHaveCount(0)
    await expect(page.getByTestId('chat-input')).toBeEditable()
    // Nothing of it is kept; were it kept, it goes with the rest at the end.
    await api.adoptChats(before)
  })

  test.describe('page suggestions', () => {
    // The suite closes them where they show (fixtures.ts): not here, where they are tested.
    test.use({ closePageSuggestions: false })

    test('on a new execution with data, it suggests what to ask; closed, they stay closed for that page', async ({
      page,
      uat,
      deployment,
    }) => {
      const suggestions = parametersFor(deployment, schema).aiChat?.pageSuggestions
      test.skip(
        suggestions === false ||
          (Array.isArray(suggestions?.wizard) && !suggestions.wizard.length),
        'aiChat.pageSuggestions turns off the suggestions of a new execution',
      )
      test.skip(
        !(await openCreateExecution(page)),
        "the app has its own create-execution flow instead of core's page",
      )
      await loadDataset(page, uat, schema, 'valid')

      const shown = page.getByTestId('page-suggestions')
      await expect(shown, 'it suggests what to ask').toBeVisible()
      await expect(
        shown.getByTestId('page-suggestion').first(),
        'at least one suggestion',
      ).toBeVisible()
      await shown.getByTestId('page-suggestions-close').click()
      await expect(shown).toHaveCount(0)

      // The data loaded again: the same kind of page, they stay closed.
      await loadDataset(page, uat, schema, 'valid')
      await expect(page.getByTestId('data-card')).toHaveAttribute(
        'data-load-status',
        'loaded',
      )
      await page.waitForLoadState('networkidle')
      await expect(shown, 'they stay closed').toHaveCount(0)
    })
  })
})
