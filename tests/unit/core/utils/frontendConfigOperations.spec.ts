import { describe, test, expect } from 'vitest'
import {
  dateRangeFilterOf,
  detailFieldsOf,
  filterParametersOf,
  frontendConfigBlockOfDag,
  frontendConfigOperationPath,
  isFrontendConfigOperation,
  resolveFrontendConfigRequest,
  type FrontendConfigOperation,
} from '@cornflow-ui/core/utils/frontendConfigOperations'
import type { FrontendConfig } from '@cornflow-ui/core/utils/frontendConfig'

const getList: FrontendConfigOperation = {
  url: '/external/items/history/',
  method: 'GET',
  schema_arg: 'schema',
  parameters: [
    {
      in: 'query',
      name: 'start_date',
      type: 'string',
      format: 'date',
      is_filter: true,
      filter_info: { filters_on: 'start_date', filter_type: 'datetime_gte', symmetric: 'end_date' },
      required: false,
    },
    {
      in: 'query',
      name: 'end_date',
      type: 'string',
      format: 'date',
      is_filter: true,
      filter_info: { filters_on: 'end_date', filter_type: 'datetime_lte', symmetric: 'start_date' },
      required: false,
    },
    { in: 'query', name: 'limit', type: 'integer' },
  ],
  response_detail_fields: {
    type: 'object',
    properties: {
      name: { type: 'string', title: { en: 'Name', es: 'Nombre' } },
      created: { type: 'string', format: 'date-time' },
      area: { type: 'string', title: 'Area', 'non-overlapping': true },
    },
    required: [],
  },
}

describe('frontendConfigBlockOfDag', () => {
  const frontendConfig: FrontendConfig = {
    etl: { planning_a: { exists: true } },
    items: { planning_a: { exists: true }, planning_b: null as unknown as Record<string, unknown> },
  }

  test('reads the entry of the DAG in the block', () => {
    expect(frontendConfigBlockOfDag(frontendConfig, 'items', 'planning_a')).toEqual({
      exists: true,
    })
  })

  test('is null without an answer, a block, an entry or an object', () => {
    expect(frontendConfigBlockOfDag(null, 'items', 'planning_a')).toBeNull()
    expect(frontendConfigBlockOfDag(frontendConfig, 'other', 'planning_a')).toBeNull()
    expect(frontendConfigBlockOfDag(frontendConfig, 'items', 'planning_c')).toBeNull()
    expect(frontendConfigBlockOfDag(frontendConfig, 'items', 'planning_b')).toBeNull()
  })
})

describe('isFrontendConfigOperation', () => {
  test('an object with an url is an operation; null or a missing url is not', () => {
    expect(isFrontendConfigOperation({ url: '/external/items/', method: 'POST' })).toBe(true)
    expect(isFrontendConfigOperation(null)).toBe(false)
    expect(isFrontendConfigOperation(undefined)).toBe(false)
    expect(isFrontendConfigOperation({ method: 'GET' })).toBe(false)
    expect(isFrontendConfigOperation({ url: ' ', method: 'GET' })).toBe(false)
  })
})

describe('frontendConfigOperationPath', () => {
  test('drops the /external prefix the API client adds', () => {
    expect(frontendConfigOperationPath({ url: '/external/items/', method: 'GET' })).toBe('/items/')
    expect(frontendConfigOperationPath({ url: '/items/', method: 'GET' })).toBe('/items/')
    expect(frontendConfigOperationPath({ url: 'items/', method: 'GET' })).toBe('/items/')
    expect(frontendConfigOperationPath({ url: '/external-items/', method: 'GET' })).toBe(
      '/external-items/',
    )
  })
})

describe('resolveFrontendConfigRequest', () => {
  test('a GET sends the DAG in schema_arg and the query as parameters', () => {
    expect(
      resolveFrontendConfigRequest(getList, {
        schema: 'planning_a',
        query: { start_date: '2026-11-01', end_date: null, area: '' },
      }),
    ).toEqual({
      method: 'GET',
      path: '/items/history/',
      params: { schema: 'planning_a', start_date: '2026-11-01' },
    })
  })

  test('without schema_arg the DAG is not sent', () => {
    expect(
      resolveFrontendConfigRequest(
        { url: '/external/items/', method: 'get', schema_arg: null },
        { schema: 'planning_a' },
      ),
    ).toEqual({ method: 'GET', path: '/items/', params: {} })
  })

  test('any other method carries the query in the path', () => {
    expect(
      resolveFrontendConfigRequest(
        { url: '/external/items/', method: 'POST' },
        { schema: 'planning_a', query: { force: true } },
      ),
    ).toEqual({ method: 'POST', path: '/items/?force=true', params: {} })
    expect(
      resolveFrontendConfigRequest({ url: '/external/items/', method: 'PUT' }),
    ).toEqual({ method: 'PUT', path: '/items/', params: {} })
  })
})

describe('detailFieldsOf', () => {
  test('lists the fields in order, titled by their key when untitled', () => {
    const fields = detailFieldsOf(getList)
    expect(fields.map((field) => [field.key, field.title, field.format])).toEqual([
      ['name', { en: 'Name', es: 'Nombre' }, undefined],
      ['created', 'created', 'date-time'],
      ['area', 'Area', undefined],
    ])
    expect(fields[2].field['non-overlapping']).toBe(true)
  })

  test('is empty without response_detail_fields', () => {
    expect(detailFieldsOf({ url: '/items/', method: 'GET' })).toEqual([])
    expect(detailFieldsOf(null)).toEqual([])
  })
})

describe('filters of a list', () => {
  test('filterParametersOf keeps the query parameters marked is_filter', () => {
    expect(filterParametersOf(getList).map((parameter) => parameter.name)).toEqual([
      'start_date',
      'end_date',
    ])
    expect(filterParametersOf(undefined)).toEqual([])
  })

  test('dateRangeFilterOf pairs datetime_gte and datetime_lte through symmetric', () => {
    const range = dateRangeFilterOf(getList)
    expect(range?.from.name).toBe('start_date')
    expect(range?.to.name).toBe('end_date')
  })

  test('dateRangeFilterOf is null when the pair is not symmetric', () => {
    const unpaired: FrontendConfigOperation = {
      ...getList,
      parameters: [
        { ...getList.parameters![0], filter_info: { filter_type: 'datetime_gte', symmetric: 'to' } },
        getList.parameters![1],
      ],
    }
    expect(dateRangeFilterOf(unpaired)).toBeNull()
  })
})
