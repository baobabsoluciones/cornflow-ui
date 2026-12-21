import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  buildHeatmap,
  parseTableView,
  readableName,
  resolveTablePresentation,
  sentenceCase,
} from '@cornflow-ui/core/utils/tablePresentation'
import {
  describeReviewTables,
  groupReviewTables,
  type ReviewTableSource,
} from '@cornflow-ui/core/composables/create-execution/reviewTables'

const heat = { type: 'heatmap', rows: 'day', columns: 'hour', value: 'need' } as const

describe('presentation hints of a table', () => {
  let warn: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => warn.mockRestore())

  describe('names', () => {
    test.each([
      ['DEMAND', 'Demand'],
      ['demand by hour', 'Demand by hour'],
      ['Gap of the MIP', 'Gap of the MIP'],
      ['  ', ''],
    ])('%s reads %s', (text, expected) => {
      expect(sentenceCase(text)).toBe(expected)
    })

    test('come from the title, in the language of the screen, else from the key', () => {
      expect(readableName('SHIFT TYPES', 'shift_types', 'en')).toBe('Shift types')
      expect(readableName({ en: 'Employees', es: 'Empleados' }, 'employees', 'es')).toBe('Empleados')
      expect(readableName(undefined, 'min_rest_hours', 'en')).toBe('Min rest hours')
    })
  })

  describe('the view', () => {
    test('is "form", "table" or a heatmap with its three fields', () => {
      expect(parseTableView('form')).toEqual({ type: 'form' })
      expect(parseTableView({ type: 'table' })).toEqual({ type: 'table' })
      expect(parseTableView({ ...heat })).toEqual(heat)
      expect(parseTableView(undefined)).toBeNull()
      expect(warn).not.toHaveBeenCalled()
    })

    test.each([['cards'], [{ type: 'heatmap', rows: 'day' }], [42], [['form']]])(
      'anything else (%j) is no view, and the console says so',
      (raw) => {
        expect(parseTableView(raw, `t-${JSON.stringify(raw)}`)).toBeNull()
        expect(warn).toHaveBeenCalledTimes(1)
      },
    )
  })

  describe('group and view of a table', () => {
    test('come from the schema', () => {
      const schema = { group: { en: 'Demand', es: 'Demanda' }, view: { ...heat } }
      expect(resolveTablePresentation('demand', schema, undefined, 'es')).toEqual({ group: 'Demanda', view: heat })
    })

    test('the app wins over the schema, key by key', () => {
      const schema = { group: 'Demand', view: { ...heat } }
      expect(resolveTablePresentation('demand', schema, { group: 'Forecast' }, 'en')).toEqual({
        group: 'Forecast',
        view: heat,
      })
      expect(resolveTablePresentation('demand', schema, { view: 'table' }, 'en')).toEqual({
        group: 'Demand',
        view: { type: 'table' },
      })
    })

    test('a wrong view of the app leaves the one of the schema', () => {
      expect(resolveTablePresentation('demand2', { view: 'form' }, { view: 'cards' as any }, 'en').view).toEqual({
        type: 'form',
      })
    })

    test('a table with no hints has no group and no view', () => {
      expect(resolveTablePresentation('lines', { type: 'array' }, undefined, 'en')).toEqual({ group: '', view: null })
    })
  })

  describe('the tables of the review', () => {
    const source = (key: string, rows: number, isObject = false): ReviewTableSource => ({
      key,
      label: key.toUpperCase(),
      rows,
      pending: 0,
      isObject,
    })
    const describe_ = (tables: ReviewTableSource[], schema: Record<string, any>, overrides = {}) =>
      describeReviewTables(tables, schema, overrides, 'en', (value) => (typeof value === 'string' ? value : ''))

    test('a table of one record is a settings list up to 8 keys, a compact table above', () => {
      const [few, many] = describe_([source('few', 8, true), source('many', 9, true)], { few: {}, many: {} })
      expect(few.view).toBe('settings')
      expect(many.view).toBe('compact')
    })

    test('declared as a form, it is a settings list whatever its size', () => {
      const [many] = describe_([source('many', 14, true)], { many: { view: 'form' } })
      expect(many.view).toBe('settings')
    })

    test('a view that does not fit the table is left aside', () => {
      const [rows, record] = describe_([source('rows', 5), source('record', 3, true)], {
        rows: { view: 'form' },
        record: { view: { ...heat } },
      })
      expect(rows.view).toBe('table')
      expect(record.view).toBe('settings')
    })

    test('a table of rows is a table unless it declares a heatmap', () => {
      const [plain, grid, forced] = describe_(
        [source('plain', 5), source('grid', 5), source('forced', 5)],
        { plain: {}, grid: { view: { ...heat } }, forced: { view: { ...heat } } },
        { forced: { view: 'table' } },
      )
      expect([plain.view, grid.view, forced.view]).toEqual(['table', 'heatmap', 'table'])
    })

    test('groups keep the order they first appear in, with the tables of no group last', () => {
      const tables = describe_([source('a', 1), source('b', 1), source('c', 1), source('d', 1)], {
        a: { group: 'People' },
        b: {},
        c: { group: 'Demand' },
        d: { group: 'People' },
      })
      expect(groupReviewTables(tables).map((group) => [group.name, group.tables.map((t) => t.key)])).toEqual([
        ['People', ['a', 'd']],
        ['Demand', ['c']],
        ['', ['b']],
      ])
    })

    test('without groups there is one list', () => {
      const groups = groupReviewTables(describe_([source('a', 1), source('b', 1)], { a: {}, b: {} }))
      expect(groups).toHaveLength(1)
      expect(groups[0].name).toBe('')
    })
  })

  describe('the grid of a heatmap', () => {
    const rows = [
      { day: 'Tue', hour: 10, need: 4 },
      { day: 'Mon', hour: 8, need: 2 },
      { day: 'Mon', hour: 10, need: 3 },
    ]

    test('has a cell per row and column value, sorted, empty where the table has no row', () => {
      expect(buildHeatmap(rows, heat)).toEqual({
        rows: ['Mon', 'Tue'],
        columns: [8, 10],
        cells: [
          [2, 3],
          [null, 4],
        ],
        min: 2,
        max: 4,
      })
    })

    test.each([
      ['a declared column is missing', rows, { ...heat, value: 'people' }, undefined],
      ['a value is not a number', [{ day: 'Mon', hour: 8, need: 'many' }], heat, undefined],
      ['two rows share a cell', [...rows, { day: 'Mon', hour: 8, need: 9 }], heat, undefined],
      ['there are no rows', [], heat, undefined],
      ['there are more cells than the cap', rows, heat, 3],
    ] as const)('there is none when %s', (_why, table, view, cap) => {
      expect(buildHeatmap(table as any, view, undefined, cap)).toBeNull()
    })

    test('the default cap is 2,000 cells', () => {
      const grid = (days: number, hours: number) =>
        Array.from({ length: days * hours }, (_, i) => ({ day: i % days, hour: Math.floor(i / days), need: i }))
      expect(buildHeatmap(grid(40, 50), heat)).not.toBeNull()
      expect(buildHeatmap(grid(41, 50), heat)).toBeNull()
    })
  })
})
