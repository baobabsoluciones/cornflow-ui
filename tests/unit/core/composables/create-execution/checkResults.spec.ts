import { describe, test, expect } from 'vitest'
import {
  checkResultsOf,
  findingRowMatcher,
} from '@cornflow-ui/core/composables/create-execution/checkResults'

describe('checkResultsOf', () => {
  const properties = {
    missing_products: {
      title: 'Missing products',
      is_warning: false,
      items: { properties: { product: { title: 'Product' }, week: {} } },
    },
    tight_capacity: { description: 'Lines above 95 %' },
    empty_check: { is_warning: false },
  }

  test('lists the checks that found something: errors first, then the ones that found most', () => {
    const results = checkResultsOf(properties, {
      tight_capacity: [{ line: 'L1' }, { line: 'L2' }],
      missing_products: [{ product: 'P-1', week: 43 }],
      empty_check: [],
    })

    expect(results.map((r) => [r.key, r.kind, r.records.length])).toEqual([
      ['missing_products', 'error', 1],
      ['tight_capacity', 'warning', 2],
    ])
  })

  test('titles a check and its columns from the schema, or from their keys in words', () => {
    const [missing] = checkResultsOf(properties, {
      missing_products: [{ product: 'P-1', week: 43, plant_code: 'N' }],
    })

    expect(missing.title).toBe('Missing products')
    expect(missing.columns).toEqual([
      { key: 'product', title: 'Product' },
      { key: 'week', title: 'Week' },
      { key: 'plant_code', title: 'Plant code' },
    ])

    const [tight] = checkResultsOf(properties, { tight_capacity: [{ line: 'L1' }] })
    expect(tight.title).toBe('Tight capacity')
    expect(tight.description).toBe('Lines above 95 %')
  })

  test('a check that returns plain values has them as one column', () => {
    const [tight] = checkResultsOf(properties, { tight_capacity: ['L1 is full', 'L2 is full'] })

    expect(tight.columns).toEqual([{ key: 'value', title: 'Value' }])
    expect(tight.records).toEqual([{ value: 'L1 is full' }, { value: 'L2 is full' }])
  })

  test('a check the data does not have, or that came back empty, found nothing', () => {
    expect(checkResultsOf(properties, {})).toEqual([])
    expect(checkResultsOf(properties, { missing_products: null, tight_capacity: {}, empty_check: '' })).toEqual([])
  })

  test('a check that returns one record found one row', () => {
    const [missing] = checkResultsOf(properties, { missing_products: { product: 'P-1', week: 43 } })
    expect(missing.records).toEqual([{ product: 'P-1', week: 43 }])
    expect(missing.value).toBeUndefined()
  })

  test('a check that returns a single value is a finding with that value', () => {
    const [slot] = checkResultsOf(
      { slot_length: { title: 'Slot length', is_warning: false } },
      { slot_length: 45 },
      'Valor',
    )
    expect(slot).toMatchObject({
      key: 'slot_length',
      kind: 'error',
      isWarning: false,
      value: 45,
      columns: [{ key: 'value', title: 'Valor' }],
      records: [{ value: 45 }],
    })
  })

  test('a check is a warning unless the schema says it is not', () => {
    const results = checkResultsOf(properties, {
      tight_capacity: [{ line: 'L1' }],
      missing_products: [{ product: 'P-1' }],
    })
    expect(results.map((r) => [r.key, r.isWarning])).toEqual([
      ['missing_products', false],
      ['tight_capacity', true],
    ])
  })

  describe('where a finding is in the data', () => {
    test('rows of a table, by the columns the target pairs', () => {
      const [short] = checkResultsOf(
        { short: { target: { table: 'demand', keys: { day: 'date', hour: 'slot' } } } },
        { short: [{ date: 'Mon', slot: 8, missing: 2 }, { date: 'Tue', slot: 10, missing: 1 }] },
      )
      expect(short.target).toEqual({
        table: 'demand',
        rowKeys: [{ day: 'Mon', hour: 8 }, { day: 'Tue', hour: 10 }],
        properties: [],
      })

      const matches = findingRowMatcher(short.target!)
      expect(matches({ day: 'Mon', hour: 8, need: 3 })).toBe(true)
      // The file may bring a number as text
      expect(matches({ day: 'Tue', hour: '10', need: 3 })).toBe(true)
      expect(matches({ day: 'Mon', hour: 10, need: 3 })).toBe(false)
    })

    test('a key of a table of one record, named by the target or by a column of the check', () => {
      const results = checkResultsOf(
        {
          slot: { target: { table: 'parameters', property: 'slot_length' } },
          negative: { target: { table: 'penalties', property_from: 'name' } },
        },
        { slot: 45, negative: [{ name: 'overtime' }, { name: 'idle' }, { name: 'overtime' }] },
      )
      expect(results.find((r) => r.key === 'slot')?.target).toEqual({ table: 'parameters', rowKeys: [], properties: ['slot_length'] })
      expect(results.find((r) => r.key === 'negative')?.target).toEqual({
        table: 'penalties',
        rowKeys: [],
        properties: ['overtime', 'idle'],
      })
    })

    test('no target, or one that names nothing, opens no table', () => {
      const results = checkResultsOf(
        { plain: {}, broken: { target: { keys: { day: 'date' } } }, empty: { target: { table: 'demand' } } },
        { plain: [{ a: 1 }], broken: [{ date: 'Mon' }], empty: [{ date: 'Mon' }] },
      )
      expect(results.map((r) => r.target)).toEqual([null, null, null])
    })
  })
})
