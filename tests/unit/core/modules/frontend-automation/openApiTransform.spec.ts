import { describe, test, expect } from 'vitest'
import {
  transformOpenApiToTableConfig,
  getRequestSchemaFromDefinitions,
  getResponseSchemaFromDefinitions,
  convertDefinitionToSchema,
} from '@cornflow-ui/core/modules/frontend-automation/openApiTransform'

// ─── convertDefinitionToSchema ───────────────────────────────────────────────

describe('convertDefinitionToSchema', () => {
  test('returns empty object schema for invalid input', () => {
    expect(convertDefinitionToSchema(null)).toEqual({
      type: 'object',
      properties: {},
      required: [],
    })
  })
  test('handles definition without properties', () => {
    const result = convertDefinitionToSchema({ required: ['x'] })
    expect(result.properties).toEqual({})
    expect(result.required).toEqual(['x'])
  })
  test("carries the backend's declared column order through", () => {
    // `order` is written beside `required`, in the same shape the backend sends for
    // c_recepciones_camiones: a logical order, while `required` happens to be alphabetical.
    const def = {
      required: ['fin_horario', 'inicio_horario', 'mes', 'numero_camiones'],
      order: ['id', 'mes', 'numero_camiones', 'inicio_horario', 'fin_horario'],
      properties: {
        id: { type: 'integer' },
        mes: { type: 'string' },
        numero_camiones: { type: 'integer' },
        inicio_horario: { type: 'string', format: 'time' },
        fin_horario: { type: 'string', format: 'time' },
      },
    }
    expect(convertDefinitionToSchema(def).order).toEqual([
      'id',
      'mes',
      'numero_camiones',
      'inicio_horario',
      'fin_horario',
    ])
  })

  test('declares no order when the backend sends none', () => {
    const plain = convertDefinitionToSchema({ properties: { a: { type: 'string' } } })
    expect(plain.order).toBeUndefined()
    // Not even on the no-properties path.
    expect(convertDefinitionToSchema({ required: ['x'] }).order).toBeUndefined()
  })

  test('converts properties with formats, choices, columns_to_join, join_from', () => {
    const def = {
      title: 'My Table',
      required: ['name'],
      properties: {
        name: { type: 'string', title: 'Name' },
        fecha: { type: 'string', format: 'date' },
        estado: { type: 'string', choices: ['A', 'B'] },
        factoria_id: { type: 'integer', columns_to_join: ['factoria'] },
        factoria: {
          type: 'string',
          join_from: 'factorias.nombre',
          value_none: { title: { en: 'ALL' } },
        },
      },
    }
    const schema = convertDefinitionToSchema(def, 'en')
    expect(schema.type).toBe('object')
    expect(schema.properties.name.required).toBe(true)
    expect(schema.properties.fecha.type).toBe('date')
    expect(schema.properties.fecha.format).toBe('date')
    expect(schema.properties.estado.choices).toEqual(['A', 'B'])
    expect(schema.properties.factoria_id.isForeignKey).toBe(true)
    expect(schema.properties.factoria_id.columnsToJoin).toEqual(['factoria'])
    expect(schema.properties.factoria.isDependentField).toBe(true)
    expect(schema.properties.factoria.foreignKeyField).toBe('factoria_id')
    expect(schema.properties.factoria.valueNone).toEqual({ title: { en: 'ALL' } })
    expect(schema.properties.factoria_id.joinKey).toBeUndefined()
    expect(schema.properties.factoria.foreignKeyJoinKey).toBeUndefined()
  })

  test('carries join_key to the FK and to its joined display fields', () => {
    const schema = convertDefinitionToSchema({
      properties: {
        origin_code: {
          type: 'integer',
          columns_to_join: ['origin'],
          join_key: 'buildings.building_code',
        },
        origin: { type: 'string', join_from: 'buildings.name' },
      },
    })
    expect(schema.properties.origin_code.joinKey).toBe('buildings.building_code')
    expect(schema.properties.origin.foreignKeyField).toBe('origin_code')
    expect(schema.properties.origin.foreignKeyJoinKey).toBe('buildings.building_code')
  })
})

// ─── getRequestSchemaFromDefinitions / getResponseSchemaFromDefinitions ──────

describe('getRequestSchemaFromDefinitions', () => {
  const definitions = {
    Areas: { properties: { id: { type: 'integer' }, name: { type: 'string' } } },
  }
  test('returns null for read-only operations', () => {
    expect(getRequestSchemaFromDefinitions('get_list', definitions, 'Areas')).toBeNull()
    expect(getRequestSchemaFromDefinitions('get_item', definitions, 'Areas')).toBeNull()
  })
  test('returns object schema for post_item', () => {
    const schema = getRequestSchemaFromDefinitions('post_item', definitions, 'Areas')
    expect(schema.type).toBe('object')
  })
  test('wraps in array for post_bulk', () => {
    const schema = getRequestSchemaFromDefinitions('post_bulk', definitions, 'Areas')
    expect(schema.type).toBe('array')
    expect(schema.items.type).toBe('object')
  })
  test('returns null when definition missing', () => {
    expect(getRequestSchemaFromDefinitions('post_item', {}, 'Nope')).toBeNull()
  })
})

describe('getResponseSchemaFromDefinitions', () => {
  const definitions = {
    Areas: { properties: { id: { type: 'integer' }, name: { type: 'string' } } },
  }
  test('get_list returns array wrapper', () => {
    const schema = getResponseSchemaFromDefinitions('get_list', 'Areas', definitions)
    expect(schema.type).toBe('array')
    expect(schema.items.type).toBe('object')
  })
  test('get_item returns object schema', () => {
    const schema = getResponseSchemaFromDefinitions('get_item', 'Areas', definitions)
    expect(schema.type).toBe('object')
  })
  test('other operations return null', () => {
    expect(getResponseSchemaFromDefinitions('post_item', 'Areas', definitions)).toBeNull()
  })
  test('resolves definition via path $ref when provided', () => {
    const paths = {
      '/areas/': {
        get: {
          responses: { default: { schema: { items: { $ref: '#/definitions/Areas' } } } },
        },
      },
    }
    const schema = getResponseSchemaFromDefinitions(
      'get_list',
      'unknown_table',
      definitions,
      'en',
      { paths, getListUrl: '/areas/' },
    )
    expect(schema.type).toBe('array')
  })
  test('returns null when definition not found', () => {
    expect(getResponseSchemaFromDefinitions('get_list', 'Nope', {})).toBeNull()
  })
})

// ─── transformOpenApiToTableConfig ───────────────────────────────────────────

describe('transformOpenApiToTableConfig', () => {
  test('builds config, sections and groups', () => {
    const openApiSchema = {
      available_automations: {
        tables: {
          areas: {
            title: { en: 'Areas' },
            group: 'grp1',
            order: 1,
            get_list: { url: '/areas/', http_method: 'GET' },
            get_item: { url: '/areas/{id}/', http_method: 'GET' },
            ignored_no_url: { foo: 'bar' },
          },
        },
        groups: { grp1: { title: { en: 'Group One' }, icon: 'mdi-folder', order: 2, section: 'sec1' } },
        sections: { sec1: { title: { en: 'Section One' }, order: 1 } },
      },
      definitions: {
        Areas: { properties: { id: { type: 'integer' }, name: { type: 'string' } } },
      },
      paths: {
        '/areas/': {
          get: {
            parameters: [{ name: 'q', in: 'query' }],
            responses: { default: { schema: { items: { $ref: '#/definitions/Areas' } } } },
          },
        },
      },
    }
    const { config, sections, groups } = transformOpenApiToTableConfig(openApiSchema, 'en')
    expect(config.areas.title).toBe('Areas')
    expect(config.areas.group).toBe('Group One')
    expect(config.areas.section).toBe('sec1')
    expect(config.areas.get_list.parameters).toEqual([{ name: 'q', in: 'query' }])
    expect(config.areas.get_list.response_schema.type).toBe('array')
    expect(config.areas.ignored_no_url).toBeUndefined()
    expect(sections[0].id).toBe('sec1')
    expect(groups[0].id).toBe('grp1')
  })
  test('drops a null "schemas" so it never reaches the visibility filters', () => {
    const openApiSchema = {
      available_automations: {
        tables: {
          nullSchemas: {
            title: { en: 'Null schemas' },
            group: null,
            section: 'sec1',
            schemas: null,
            get_list: { url: '/null-schemas/', http_method: 'GET' },
          },
          withSchemas: {
            title: { en: 'With schemas' },
            group: null,
            section: 'sec1',
            schemas: ['dagA'],
            get_list: { url: '/with-schemas/', http_method: 'GET' },
          },
        },
        groups: {},
        sections: { sec1: { title: { en: 'Section One' }, order: 1 } },
      },
      definitions: {},
      paths: {},
    }
    const { config } = transformOpenApiToTableConfig(openApiSchema, 'en')
    // Absent, not null: the filters treat "absent" as "visible in all schemas".
    expect('schemas' in config.nullSchemas).toBe(false)
    expect(config.withSchemas.schemas).toEqual(['dagA'])
  })
  test('keeps "visible": false on the table, and nothing when the table is visible', () => {
    const openApiSchema = {
      available_automations: {
        tables: {
          hidden: {
            title: { en: 'Hidden' },
            group: null,
            visible: false,
            get_list: { url: '/hidden/', http_method: 'GET' },
          },
          shown: {
            title: { en: 'Shown' },
            group: null,
            visible: true,
            get_list: { url: '/shown/', http_method: 'GET' },
          },
        },
      },
      definitions: {},
      paths: {},
    }
    const { config } = transformOpenApiToTableConfig(openApiSchema, 'en')
    expect(config.hidden.visible).toBe(false)
    expect(config.hidden.get_list.url).toBe('/hidden/')
    expect('visible' in config.shown).toBe(false)
  })
  test('handles tables-only available_automations (no groups/sections)', () => {
    const openApiSchema = {
      available_automations: {
        simple: { title: 'Simple', get_list: { url: '/s/', http_method: 'GET' } },
      },
      definitions: { Simple: { properties: { id: { type: 'integer' } } } },
      paths: {},
    }
    const { config } = transformOpenApiToTableConfig(openApiSchema)
    expect(config.simple.title).toBe('Simple')
  })
})
