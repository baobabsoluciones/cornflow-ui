import { describe, test, expect } from 'vitest'
import {
  JOIN_SOURCES,
  readData,
  readingBlockers,
  readingPassesByItself,
  type DataSource,
} from '@cornflow-ui/core/composables/create-execution/dataReading'

const schema = {
  required: ['employees', 'parameters'],
  properties: {
    parameters: { type: 'object', properties: { horizon: {}, slot: {} } },
    employees: { type: 'array', items: { properties: { id: {}, name: {}, manager: {} } } },
    shifts: { type: 'array', items: { properties: { id: {}, start: {}, end: {} } } },
  },
}

const sheet = (name: string, content: unknown, file = 'week.xlsx'): DataSource => ({
  file,
  name,
  kind: 'sheet',
  content,
})
const csv = (file: string, content: unknown): DataSource => ({
  file,
  name: file.replace(/\.csv$/, ''),
  kind: 'file',
  content,
})

const parameters = sheet('parameters', { horizon: 1, slot: 60 })
const employees = sheet('employees', [
  { id: 1, name: 'Ana', manager: true },
  { id: 2, name: 'Luis', manager: false },
])
const shifts = sheet('shifts', [{ id: 'M', start: '08:00', end: '15:00' }])

const statusOf = (reading: ReturnType<typeof readData>['reading']) =>
  Object.fromEntries(reading.sources.map((source) => [source.name, source.status]))

describe('readData', () => {
  test('sources named as tables become the data, and nothing needs the planner', () => {
    const { reading, data } = readData([parameters, employees, shifts], schema)

    expect(data).toEqual({
      parameters: { horizon: 1, slot: 60 },
      employees: employees.content,
      shifts: shifts.content,
    })
    expect(reading.missing).toEqual([])
    expect(reading.conflicts).toEqual([])
    expect(readingPassesByItself(reading)).toBe(true)
  })

  test('different tables from different files are put together', () => {
    const { reading, data } = readData(
      [
        csv('employees.csv', employees.content),
        csv('shifts.csv', shifts.content),
        { file: 'rest.json', name: 'parameters', kind: 'key', content: { horizon: 2 } },
      ],
      schema,
    )

    expect(Object.keys(data).sort()).toEqual(['employees', 'parameters', 'shifts'])
    expect(readingPassesByItself(reading)).toBe(true)
  })

  test('a missing table is required or optional as the schema says; a required one blocks', () => {
    const { reading } = readData([employees], schema)

    expect(reading.missing).toEqual([
      { table: 'parameters', required: true },
      { table: 'shifts', required: false },
    ])
    expect(readingBlockers(reading)).toBe(1)

    const optionalOnly = readData([employees, parameters], schema).reading
    expect(readingBlockers(optionalOnly)).toBe(0)
    expect(readingPassesByItself(optionalOnly)).toBe(true)
  })

  describe('a source that matches no table', () => {
    const empleados = sheet('Empleados', [{ id: 1, name: 'Ana', manager: true }])
    const notes = sheet('Notas', [{ texto: 'Revisar con Marta' }])

    test('is offered the table whose columns it matches best, and blocks until the user says', () => {
      const { reading, data } = readData([parameters, empleados], schema)

      expect(reading.sources[1]).toMatchObject({
        status: 'unmatched',
        suggestion: 'employees',
        columns: ['id', 'name', 'manager'],
        rows: 1,
      })
      expect(data.employees).toBeUndefined()
      expect(readingBlockers(reading)).toBe(2) // the sheet, and the required table it would be
    })

    test('becomes the table the user picks, the suggested one or another', () => {
      const id = 'week.xlsx::Empleados'

      const suggested = readData([parameters, empleados], schema, { [id]: 'employees' })
      expect(statusOf(suggested.reading).Empleados).toBe('matched-by-user')
      expect(suggested.data.employees).toEqual(empleados.content)
      expect(readingBlockers(suggested.reading)).toBe(0)
      // Not by itself: the planner sees what was matched
      expect(readingPassesByItself(suggested.reading)).toBe(false)

      const other = readData([parameters, empleados], schema, { [id]: 'shifts' })
      expect(other.data.shifts).toEqual(empleados.content)
      expect(other.data.employees).toBeUndefined()
    })

    test('is left out when the user says so, and nothing of it reaches the data', () => {
      const { reading, data } = readData([parameters, employees, empleados], schema, {
        'week.xlsx::Empleados': null,
      })

      expect(reading.sources[2]).toMatchObject({ status: 'left-out', leftOutByUser: true })
      expect(Object.keys(data)).toEqual(['parameters', 'employees'])
      expect(readingBlockers(reading)).toBe(0)
    })

    test('is left out by itself when it looks like no table', () => {
      const { reading, data } = readData([parameters, employees, notes], schema)

      expect(reading.sources[2]).toMatchObject({
        status: 'left-out',
        suggestion: null,
        leftOutByUser: false,
      })
      expect(data.Notas).toBeUndefined()
      expect(readingBlockers(reading)).toBe(0)
      expect(readingPassesByItself(reading)).toBe(false)
    })

    test('is not offered a table that already has a source of its name', () => {
      const { reading } = readData([parameters, employees, empleados], schema)

      expect(reading.sources[2]).toMatchObject({ status: 'left-out', suggestion: null })
    })

    test('a key/value sheet read as a list is offered, and becomes, the key/value table', () => {
      // "horizon | 1" was taken as the header row
      const ajustes = sheet('Ajustes', [{ horizon: 'slot', '1': 60 }])

      const { reading } = readData([employees, ajustes], schema)
      expect(reading.sources[1]).toMatchObject({ status: 'unmatched', suggestion: 'parameters' })

      const { data } = readData([employees, ajustes], schema, {
        'week.xlsx::Ajustes': 'parameters',
      })
      expect(data.parameters).toEqual({ horizon: '1', slot: 60 })
    })

    test('something that is not rows is left out', () => {
      const { reading } = readData([parameters, employees, sheet('version', 3)], schema)

      expect(reading.sources[2]).toMatchObject({ status: 'left-out', rows: 0 })
    })
  })

  describe('a table that comes from several sources', () => {
    const more = csv('employees.csv', [{ id: 3, name: 'Rosa', manager: false }])
    const sources = [parameters, employees, { ...more, name: 'employees' }]

    test('is a conflict, with its rows joined until the user says otherwise', () => {
      const { reading, data } = readData(sources, schema)

      expect(reading.conflicts).toEqual([
        {
          table: 'employees',
          kind: 'rows',
          sources: [
            { id: 'week.xlsx::employees', rows: 2 },
            { id: 'employees.csv::employees', rows: 1 },
          ],
          choice: JOIN_SOURCES,
        },
      ])
      expect(data.employees.map((row: any) => row.id)).toEqual([1, 2, 3])
      expect(readingBlockers(reading)).toBe(0)
      expect(readingPassesByItself(reading)).toBe(false)
    })

    test.each([
      ['week.xlsx::employees', [1, 2]],
      ['employees.csv::employees', [3]],
      [JOIN_SOURCES, [1, 2, 3]],
    ])('with the choice %s it has the rows %j', (choice, ids) => {
      const { reading, data } = readData(sources, schema, {}, { employees: choice })

      expect(reading.conflicts[0].choice).toBe(choice)
      expect(data.employees.map((row: any) => row.id)).toEqual(ids)
    })

    test('a key/value table is combined with the later source winning, or taken from one', () => {
      const later = sheet('parameters', { slot: 30, start: '2026-01-05' }, 'b.xlsx')
      const both = [parameters, later, employees]

      const combined = readData(both, schema)
      expect(combined.reading.conflicts[0]).toMatchObject({ table: 'parameters', kind: 'settings' })
      expect(combined.data.parameters).toEqual({ horizon: 1, slot: 30, start: '2026-01-05' })

      const first = readData(both, schema, {}, { parameters: 'week.xlsx::parameters' })
      expect(first.data.parameters).toEqual({ horizon: 1, slot: 60 })
    })

    test('a source the user matched to a table that has one already is a conflict too', () => {
      const empleados = sheet('Personal', [{ id: 9, name: 'Eva', manager: false }], 'extra.xlsx')

      const { reading, data } = readData(
        [parameters, employees, empleados],
        schema,
        { 'extra.xlsx::Personal': 'employees' },
      )

      expect(reading.conflicts).toHaveLength(1)
      expect(data.employees).toHaveLength(3)
    })
  })

  test('a file that could not be read blocks, whatever the rest holds', () => {
    const { reading } = readData([parameters, employees], schema)

    expect(readingBlockers({ ...reading, unreadable: [{ file: 'bad.json', reason: 'x' }] })).toBe(1)
  })

  test('without sources nothing passes by itself', () => {
    expect(readingPassesByItself(readData([], { properties: {} }).reading)).toBe(false)
  })
})
