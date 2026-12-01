/**
 * Master tables (frontend automation), read only: the tables the client's backend describes at
 * `/external/frontend-automation/`, listed under "Master data" in the side menu.
 *
 * - The menu has them in the sections of the backend, in its order (or in one group when it has
 *   no sections).
 * - Each one opens from the menu and shows the rows its list gives (`get_list`, read from the page
 *   with the user's session), and downloads to Excel with them.
 *
 * Nothing is changed: master tables are reference data others use, with rules the suite does not
 * know. Where the backend has no frontend automation, the tests are skipped.
 */
import { test, expect } from '../../harness/fixtures'
import {
  downloadTable,
  forEachTab,
  visibleTable,
} from '../../harness/executionData'
import { openHistory } from '../../harness/history'
import {
  backendList,
  liveMasterData,
  masterMenuGroups,
  masterMenuPages,
  openMasterPage,
  tablesOn,
  urlFriendly,
} from '../../harness/masterData'
import { leaveMenu } from '../../harness/navigation'
import type { MasterData, MasterTable } from '../../harness/run'
import { activeSchema } from '../../harness/schemas'

test.describe('master tables', () => {
  let masterData: MasterData
  let schema = ''
  let tables: [string, MasterTable][] = []

  test.beforeEach(async ({ page }) => {
    await openHistory(page)
    masterData = await liveMasterData(page)
    schema = await activeSchema(page)
    tables = tablesOn(masterData, schema)
    test.skip(
      !tables.length,
      'the backend has no master tables here (frontend automation)',
    )
  })

  test('the menu has them in the sections of the backend, in its order', async ({
    page,
  }) => {
    const sectionIds = masterData.sections.map((section) => section.id)
    const inSections = sectionIds.filter((id) =>
      tables.some(([, table]) => table.section === id),
    )
    const outside = tables.some(([, table]) => table.section === null)
    const groups = await masterMenuGroups(page)

    if (!inSections.length) {
      expect(groups, 'one group of master data').toEqual(['master-data'])
      return
    }
    // A group per section with tables, named after its id, in the backend's order; then, if any
    // table is in no section, a last group named after its place in the menu. Ids may be numbers,
    // so the groups are told apart by where they are, not by how their names look.
    expect(
      groups,
      `a group per section, in the backend's order, and ${outside ? 'a' : 'no'} group for the tables in no section`,
    ).toEqual([
      ...inSections.map((id) => `master-data-${id}`),
      ...(outside ? [`master-data-${inSections.length}`] : []),
    ])
  })

  test('each opens from the menu, shows the rows its backend gives and downloads them to Excel', async ({
    page,
    deployment,
  }) => {
    const byAddress = new Map(
      tables.map(([key, table]) => [urlFriendly(key), { key, table }]),
    )
    const seen = new Set<string>()

    for (const group of await masterMenuGroups(page)) {
      for (const href of await masterMenuPages(page, group)) {
        await leaveMenu(page)
        await openMasterPage(page, group, href)
        await forEachTab(page, async (address) => {
          const found = byAddress.get(address)
          expect(
            found,
            `"${address}" is a master table of the backend`,
          ).toBeDefined()
          const { key, table } = found!
          if (seen.has(key)) return
          seen.add(key)
          await test.step(key, async () => {
            const list = await backendList(page, deployment, table, schema)
            if (list.paged) {
              test.info().annotations.push({
                type: 'note',
                description: `"${key}" is listed a page at a time: its rows are not counted`,
              })
              return
            }
            await expect(
              visibleTable(page),
              `"${key}" shows the rows its backend gives`,
            ).toHaveAttribute('data-rows', String(list.rows))
            const [sheet] = await downloadTable(page)
            expect(sheet.rows - 1, `"${key}" downloads its rows to Excel`).toBe(
              list.rows,
            )
          })
        })
      }
    }
    expect([...seen].sort(), 'every master table opens from the menu').toEqual(
      tables.map(([key]) => key).sort(),
    )
  })
})
