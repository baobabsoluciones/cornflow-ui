/**
 * Master tables: the tables the client's backend describes through frontend automation
 * (`/external/frontend-automation/`), which the app lists under "Master data" in the side menu
 * (`/configuration/…`): a group per section of the backend's, in its order, or one group when it
 * has no sections.
 *
 * What the backend has is read from the page, with the user's session, as the app reads it.
 */
import { expect, type Locator, type Page } from '@playwright/test'
import type { Deployment, MasterData, MasterTable } from './run'
import { readDescription } from './session'
import { tableKeyOf, visibleTable } from './executionData'
import { externalUrl, readFromPage, sendFromPage } from './external'
import { leaveMenu, openMenuGroup, unfoldMenu } from './navigation'

/** The master tables of the app open in `page`, once it has asked the backend for them. */
export async function liveMasterData(page: Page): Promise<MasterData> {
  let masterData: MasterData | null = null
  await expect
    .poll(
      async () => {
        masterData = (await readDescription(page)).masterData
        return masterData !== null
      },
      { message: 'the app has asked for its master tables', timeout: 30_000 },
    )
    .toBe(true)
  return masterData!
}

/** The master tables shown on the DAG `schema`: those for every DAG and those for it. */
export function tablesOn(
  masterData: MasterData,
  schema: string,
): [string, MasterTable][] {
  return Object.entries(masterData.tables).filter(
    ([, table]) => !table.schemas || table.schemas.includes(schema),
  )
}

/** The key of a table as its address has it (the app's `toUrlFriendly`). */
export function urlFriendly(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/\s+/g, '-')
    .replaceAll(/[^a-z0-9\-_]/g, '')
    .replaceAll(/-{2,}/g, '-')
    .replaceAll(/(?:^-)|(?:-$)/g, '')
}

/** What makes the app ask for a list a page at a time: a parameter for these, by name or filter. */
const PAGING = ['limit', 'offset']

/** What the backend's list of a table gives. */
export interface BackendList {
  /** Rows it gives: a list, one per item; one object (a table of parameters), one. */
  rows: number
  /** The rows themselves, as the backend gives them. */
  items: Record<string, unknown>[]
  /** It is given a page at a time: the rows of one page are not all the table has. */
  paged: boolean
}

/**
 * Reads a table's list from the backend, from the page and with the user's session, as the app
 * does: `<backend>/external<get_list url>`, with the default value of each of its query parameters,
 * and the DAG open when the deployment has several.
 */
export async function backendList(
  page: Page,
  deployment: Deployment,
  table: MasterTable,
  schema: string,
): Promise<BackendList> {
  const list = table.operations.get_list
  expect(list, 'the table has a list (get_list)').toBeDefined()
  const query = list.parameters.filter((parameter) => parameter.in === 'query')
  const values: Record<string, string> = {}
  for (const parameter of query) {
    if (parameter.default !== null && !PAGING.includes(parameter.name))
      values[parameter.name] = String(parameter.default)
  }
  if (deployment.schemas.length > 1) values.schema = schema
  const { status, body } = await readFromPage(
    page,
    externalUrl(deployment, list.url, values),
  )
  expect(status, `the backend gives the list of ${list.url}`).toBe(200)
  const envelope =
    body && typeof body === 'object' && !Array.isArray(body)
      ? ['results', 'data', 'items']
          .map((key) => (body as Record<string, unknown>)[key])
          .find(Array.isArray)
      : undefined
  const items = (
    Array.isArray(body)
      ? body
      : Array.isArray(envelope)
        ? envelope
        : body && typeof body === 'object'
          ? [body]
          : []
  ) as Record<string, unknown>[]
  return {
    rows: items.length,
    items,
    paged: query.some(
      (parameter) =>
        PAGING.includes(parameter.name) ||
        PAGING.includes(parameter.filterType ?? ''),
    ),
  }
}

/** The groups of the side menu with master tables, in their order. */
export async function masterMenuGroups(page: Page): Promise<string[]> {
  await unfoldMenu(page)
  return page
    .getByTestId('app-drawer-general-block')
    .locator('[data-testid^="drawer-group-master-data"]')
    .evaluateAll((groups) =>
      groups.map((group) =>
        group.getAttribute('data-testid')!.slice('drawer-group-'.length),
      ),
    )
}

/**
 * The pages of master tables of a group of the menu: a page of its own, or its pages, leaving out
 * the app's own pages of a section (`/configuration/section/…`). Opens the group.
 */
export async function masterMenuPages(
  page: Page,
  group: string,
): Promise<string[]> {
  await unfoldMenu(page)
  const own = page.getByTestId(`drawer-group-${group}`).locator(':scope > a')
  const links = (await own.count()) ? own : await openMenuGroup(page, group)
  const hrefs = await links.evaluateAll((all) =>
    all.map((link) => link.getAttribute('href') ?? ''),
  )
  return hrefs.filter((href) => !href.includes('/configuration/section/'))
}

/** Opens a page of a group of the menu, as the user does. */
export async function openMasterPage(
  page: Page,
  group: string,
  href: string,
): Promise<void> {
  await unfoldMenu(page)
  const own = page.getByTestId(`drawer-group-${group}`).locator(':scope > a')
  const link = (await own.count())
    ? own
    : (await openMenuGroup(page, group)).and(page.locator(`a[href="${href}"]`))
  await link.click()
  await page.waitForURL((url) => url.href.includes(href))
  await leaveMenu(page)
}

/**
 * Opens the master table `key` from the side menu, as the user does: the page of its group, then
 * its tab when the page has several. Returns the table, ready.
 */
export async function openMasterTable(
  page: Page,
  key: string,
): Promise<Locator> {
  const address = urlFriendly(key)
  for (const group of await masterMenuGroups(page)) {
    for (const href of await masterMenuPages(page, group)) {
      await leaveMenu(page)
      await openMasterPage(page, group, href)
      await page.waitForLoadState('networkidle')
      const tabs = page.getByTestId('data-table-tabs').first().getByRole('tab')
      const count = await tabs.count()
      for (let index = 0; index < Math.max(count, 1); index++) {
        if (count) {
          await tabs.nth(index).click()
          await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true')
        }
        if (tableKeyOf(page.url()) !== address) continue
        await expect(visibleTable(page)).toHaveAttribute('data-status', 'ready')
        return visibleTable(page)
      }
    }
  }
  throw new Error(`the side menu has no page with the master table "${key}"`)
}

/**
 * Deletes the row `id` of a master table straight on the backend (`delete_item`), from the page
 * with the user's session: to take away a row a test added, when the test could not.
 */
export async function deleteMasterRow(
  page: Page,
  deployment: Deployment,
  table: MasterTable,
  id: string | number,
): Promise<void> {
  const remove = table.operations.delete_item
  expect(remove, 'the table deletes rows (delete_item)').toBeDefined()
  const path = remove.url
    .replace('{idx}', String(id))
    .replace('<int:idx>', String(id))
    .replace('<idx>', String(id))
  const { status } = await sendFromPage(
    page,
    remove.method,
    externalUrl(deployment, path),
  )
  expect(status, `the backend deletes the row ${id}`).toBeLessThan(300)
}

/** A table name as the app compares it: snake_case, from kebab-case or camelCase, in lower case. */
function tableName(name: string): string {
  if (name.includes('_') || name.includes('-'))
    return name.replaceAll('-', '_').toLowerCase()
  if (name !== name.toLowerCase() && name !== name.toUpperCase())
    return name.replaceAll(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()
  return name.toLowerCase()
}

/** Also without separators: `ENOLECTIVOSC` is `e_no_lectivos_c`. */
const collapsed = (name: string) => tableName(name).replaceAll(/[_-]/g, '')

/**
 * The master table the create-execution review compares the data table `key` with, as the app
 * matches them (useMasterTableMatch): by the master's data table (`model_table_name`) or its own
 * key, with or without separators. Any master table, whatever DAG it is shown for.
 */
export function masterTableFor(
  masterData: MasterData,
  key: string,
): [string, MasterTable] | undefined {
  const same = (name: string | null) =>
    !!name &&
    (tableName(name) === tableName(key) || collapsed(name) === collapsed(key))
  return Object.entries(masterData.tables).find(
    ([masterKey, table]) => same(table.modelTableName) || same(masterKey),
  )
}
