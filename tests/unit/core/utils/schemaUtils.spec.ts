import { describe, test, expect } from 'vitest'
import {
  getExcludedKeysForMasterTableCompare,
  orderedRowMatchKeyCandidates,
  rowMatchKeyPart,
  buildRowMatchKey,
  isUniqueKeyForRows,
  resolveMatchKeyFields,
  applyMasterTableDisplayNormalization,
  getForeignKeyFieldName,
  getDependentFields,
  formatTitle,
  resolveDefaultGroupName,
  parseJoinFrom,
  getFkJoinKeyColumn,
  getDependentFieldJoinKeyColumn,
  findJoinedRowByFkValue,
  resolveTableConfigTitles,
  getAvailableLocales,
  isParameterTableSchema,
  isParameterTableAutomationConfig,
  getListResponseRowProperties,
  normalizeGetListResponseToRows,
  isAllowLoadFromDbDisabled,
  isParameterPropertySchemaVisible,
  isTableSchemaVisible,
  normalizeJsonSchemaPropertyTypeForUi,
  getInstanceSchemaRootForTables,
  normalizeTableNameForEtlLookup,
  getInstanceTableJsonSchemaForKey,
  getInstanceTableSchemaColumns,
  getMasterJoinedDisplayColumns,
  buildLowercasedKeyMap,
  resolveComparableLowercasedKeys,
  getSolutionSchemaRootForTables,
  getSolutionTableJsonSchemaForKey,
  pickInstanceDataForEtlPayload,
  isMasterDataParameterObjectTable,
  filterParameterObjectByVisibleProperties,
  stripInvisibleParameterPropertiesFromInstanceData,
  stripFrontendRowIdsFromInstanceData,
  normalizeMasterListToParameterRows,
  parameterRowsToParameterObject,
  transformJsonSchemaToAutomationFormat,
  joinPropertiesOf,
  displayValueMatchesValueNone,
  resolveDisplayValuesToFkIds,
  getExecutionConfigFromSchemaConfig,
  mergeAppConfigFields,
  getLoadFilterFields,
  pickLoadFilterValues,
  coerceValueToJsonSchemaField,
  coerceSolutionDataBySchema,
} from '@cornflow-ui/core/utils/schemaUtils'

// ─── formatTitle / resolveDefaultGroupName / parseJoinFrom ───────────────────

describe('formatTitle', () => {
  test('capitalizes and joins snake_case words', () => {
    expect(formatTitle('factoria_id')).toBe('Factoria Id')
    expect(formatTitle('name')).toBe('Name')
    expect(formatTitle('')).toBe('')
  })
})

describe('resolveDefaultGroupName', () => {
  test('maps known group keys to i18n keys, otherwise returns the key', () => {
    expect(resolveDefaultGroupName('input-tables')).toBe('table.groups.inputTables')
    expect(resolveDefaultGroupName('output-tables')).toBe('table.groups.outputTables')
    expect(resolveDefaultGroupName('other')).toBe('other')
  })
})

describe('parseJoinFrom', () => {
  test('parses table.field', () => {
    expect(parseJoinFrom('factorias.nombre')).toEqual({
      table: 'factorias',
      field: 'nombre',
    })
  })
  test('returns null for invalid inputs', () => {
    expect(parseJoinFrom('')).toBeNull()
    expect(parseJoinFrom('noseparator')).toBeNull()
    expect(parseJoinFrom('a.b.c')).toBeNull()
    // @ts-expect-error testing non-string
    expect(parseJoinFrom(null)).toBeNull()
  })
})

describe('FK join key', () => {
  test('getFkJoinKeyColumn reads joinKey or join_key', () => {
    expect(getFkJoinKeyColumn({ joinKey: 'buildings.building_code' })).toBe('building_code')
    expect(getFkJoinKeyColumn({ join_key: 'buildings.building_code' })).toBe('building_code')
  })
  test('getFkJoinKeyColumn is null without a valid join key', () => {
    expect(getFkJoinKeyColumn({ columnsToJoin: ['building'] })).toBeNull()
    expect(getFkJoinKeyColumn({ joinKey: 'building_code' })).toBeNull()
    expect(getFkJoinKeyColumn(undefined)).toBeNull()
  })
  test('getDependentFieldJoinKeyColumn reads foreignKeyJoinKey', () => {
    expect(
      getDependentFieldJoinKeyColumn({ foreignKeyJoinKey: 'buildings.building_code' }),
    ).toBe('building_code')
    expect(getDependentFieldJoinKeyColumn({ joinFrom: 'buildings.name' })).toBeNull()
  })

  const rows = [
    { id: 5, building_code: 2, origin_code: 8, name: 'Id 5' },
    { id: 9, building_code: 5, name: 'Code 5' },
    { id: 1, origin_code: 6, name: 'Named like the FK' },
  ]
  test('findJoinedRowByFkValue with a join key matches that column only', () => {
    const dep = { foreignKeyField: 'origin_code', foreignKeyJoinKey: 'buildings.building_code' }
    expect(findJoinedRowByFkValue(rows, dep, 5)?.name).toBe('Code 5')
    expect(findJoinedRowByFkValue(rows, dep, 6)).toBeUndefined()
  })
  test('findJoinedRowByFkValue without a join key matches id or a column named like the FK', () => {
    const dep = { foreignKeyField: 'origin_code' }
    expect(findJoinedRowByFkValue(rows, dep, 5)?.name).toBe('Id 5')
    expect(findJoinedRowByFkValue(rows, dep, '6')?.name).toBe('Named like the FK')
  })
})

// ─── Row matching ────────────────────────────────────────────────────────────

describe('orderedRowMatchKeyCandidates', () => {
  test('prioritizes codigo/code/name and ignores id-like keys, sorts rest', () => {
    const result = orderedRowMatchKeyCandidates([
      'id',
      'created_at',
      'zzz',
      'nombre',
      'codigo_factoria',
      'aaa',
    ])
    expect(result[0]).toBe('codigo_factoria')
    expect(result[1]).toBe('nombre')
    expect(result).not.toContain('id')
    expect(result).not.toContain('created_at')
    // rest sorted alphabetically
    expect(result.slice(2)).toEqual(['aaa', 'zzz'])
  })
})

describe('rowMatchKeyPart', () => {
  test('handles null/undefined/object/primitive', () => {
    expect(rowMatchKeyPart(null)).toBe('')
    expect(rowMatchKeyPart(undefined)).toBe('')
    expect(rowMatchKeyPart(42)).toBe('42')
    expect(rowMatchKeyPart('x')).toBe('x')
    expect(rowMatchKeyPart({ a: 1 })).toBe('{"a":1}')
  })
})

describe('buildRowMatchKey', () => {
  test('builds composite key with exact then case-insensitive lookup', () => {
    const row = { Codigo: 'A1', nombre: 'Foo' }
    expect(buildRowMatchKey(row, ['Codigo', 'nombre'])).toBe('A1Foo')
    // case-insensitive fallback
    expect(buildRowMatchKey(row, ['codigo'])).toBe('A1')
  })
  test('returns empty for non-object or empty fields', () => {
    expect(buildRowMatchKey(null, ['a'])).toBe('')
    expect(buildRowMatchKey({ a: 1 }, [])).toBe('')
  })
})

describe('isUniqueKeyForRows', () => {
  test('true when no rows or no fields', () => {
    expect(isUniqueKeyForRows([], ['id'])).toBe(true)
    expect(isUniqueKeyForRows([{ id: 1 }], [])).toBe(true)
  })
  test('detects unique vs duplicate composite keys', () => {
    const rows = [{ codigo: 'A' }, { codigo: 'B' }]
    expect(isUniqueKeyForRows(rows, ['codigo'])).toBe(true)
    const dup = [{ codigo: 'A' }, { codigo: 'A' }]
    expect(isUniqueKeyForRows(dup, ['codigo'])).toBe(false)
  })
})

describe('resolveMatchKeyFields', () => {
  test('falls back to ["id"] when no sample row', () => {
    expect(resolveMatchKeyFields([], [])).toEqual(['id'])
  })
  test('uses configured match fields when all present', () => {
    const data = [{ codigo: 'A', nombre: 'x', extra: 1 }]
    expect(resolveMatchKeyFields(data, [], ['codigo', 'nombre'])).toEqual([
      'codigo',
      'nombre',
    ])
  })
  test('ignores configured match fields when not all present, falls to heuristic', () => {
    const data = [
      { codigo: 'A', nombre: 'x' },
      { codigo: 'B', nombre: 'y' },
    ]
    const result = resolveMatchKeyFields(data, [], ['codigo', 'missing'])
    expect(result).toContain('codigo')
  })
  test('grows to a unique composite key across datasets', () => {
    const instance = [
      { codigo: 'A', nombre: 'x' },
      { codigo: 'A', nombre: 'y' },
    ]
    const master = [
      { codigo: 'A', nombre: 'x' },
      { codigo: 'A', nombre: 'y' },
    ]
    const result = resolveMatchKeyFields(instance, master)
    expect(result.length).toBeGreaterThanOrEqual(1)
    expect(isUniqueKeyForRows(instance, result)).toBe(true)
  })
})

// ─── getExcludedKeysForMasterTableCompare ────────────────────────────────────

describe('getExcludedKeysForMasterTableCompare', () => {
  test('returns empty set without props', () => {
    expect(getExcludedKeysForMasterTableCompare(null).size).toBe(0)
    expect(getExcludedKeysForMasterTableCompare({}).size).toBe(0)
  })
  test('excludes FK columns and backing FK of dependent fields', () => {
    const tableConfig = {
      get_list: {
        response_schema: {
          type: 'array',
          items: {
            properties: {
              factoria_id: { columnsToJoin: ['factoria'], isForeignKey: true },
              factoria: { joinFrom: 'factorias.nombre', isDependentField: true },
              nombre: { type: 'string' },
            },
          },
        },
      },
    }
    const set = getExcludedKeysForMasterTableCompare(tableConfig)
    expect(set.has('factoria_id')).toBe(true)
    expect(set.has('factoria')).toBe(false)
    expect(set.has('nombre')).toBe(false)
  })
})

// ─── applyMasterTableDisplayNormalization ────────────────────────────────────

describe('applyMasterTableDisplayNormalization', () => {
  test('returns rows unchanged when empty or no dictionaries', () => {
    const rows = [{ a: 1 }]
    expect(applyMasterTableDisplayNormalization([], {}, undefined)).toEqual([])
    expect(applyMasterTableDisplayNormalization(rows, {}, undefined)).toBe(rows)
    expect(
      applyMasterTableDisplayNormalization(rows, {}, { dictionaries: {} } as any),
    ).toBe(rows)
  })
  test('fills display field from source dictionary when empty or equal to code', () => {
    const rows = [{ codigo: 'C1', nombre: '' }, { codigo: 'C1', nombre: 'C1' }]
    const fullInstanceData = {
      factorias: [{ codigo: 'C1', nombre: 'Factoria Uno' }],
    }
    const strategy = {
      dictionaries: {
        d1: {
          sourceTable: 'factorias',
          keyField: 'codigo',
          valueField: 'nombre',
          targetFields: ['nombre'],
        },
      },
    } as any
    const out = applyMasterTableDisplayNormalization(
      rows,
      fullInstanceData,
      strategy,
    ) as any[]
    expect(out[0].nombre).toBe('Factoria Uno')
    expect(out[1].nombre).toBe('Factoria Uno')
  })
})

// ─── resolveTableConfigTitles ────────────────────────────────────────────────

describe('resolveTableConfigTitles', () => {
  test('returns input when falsy', () => {
    expect(resolveTableConfigTitles(null, 'en')).toBeNull()
  })
  test('resolves table, group, and nested schema titles', () => {
    const tableConfig = {
      areas: {
        _originalTitle: { en: 'Areas', es: 'Áreas' },
        _originalGroup: { en: 'Input', es: 'Entrada' },
        title: 'old',
        group: 'old',
        get_list: {
          response_schema: {
            _originalTitle: { en: 'Schema', es: 'Esquema' },
            _originalDescription: { en: 'Desc', es: 'Descripción' },
            properties: { name: { _originalTitle: { en: 'Name', es: 'Nombre' } } },
            items: { _originalTitle: { en: 'Item', es: 'Elemento' } },
          },
        },
      },
      empty: null,
    }
    const resolved = resolveTableConfigTitles(tableConfig, 'es')
    expect(resolved.areas.title).toBe('Áreas')
    expect(resolved.areas.group).toBe('Entrada')
    expect(resolved.areas.get_list.response_schema.title).toBe('Esquema')
    expect(resolved.areas.get_list.response_schema.description).toBe('Descripción')
    expect(resolved.areas.get_list.response_schema.properties.name.title).toBe('Nombre')
    expect(resolved.areas.get_list.response_schema.items.title).toBe('Elemento')
  })
})

// ─── FK helpers ──────────────────────────────────────────────────────────────

describe('getForeignKeyFieldName / getDependentFields', () => {
  const schema = {
    properties: {
      factoria_id: { columnsToJoin: ['factoria', 'codigo_factoria'] },
      factoria: { joinFrom: 'factorias.nombre' },
    },
  }
  test('finds FK field for a dependent field', () => {
    expect(getForeignKeyFieldName('factoria', schema)).toBe('factoria_id')
    expect(getForeignKeyFieldName('unknown', schema)).toBeNull()
    expect(getForeignKeyFieldName('factoria', {})).toBeNull()
  })
  test('lists dependent fields for an FK', () => {
    expect(getDependentFields('factoria_id', schema)).toEqual([
      'factoria',
      'codigo_factoria',
    ])
    expect(getDependentFields('missing', schema)).toEqual([])
    expect(getDependentFields('x', {})).toEqual([])
  })
})

// ─── getAvailableLocales ─────────────────────────────────────────────────────

describe('getAvailableLocales', () => {
  test('collects sorted unique locales from a multilingual object', () => {
    // isMultilingualTitle treats any plain object as multilingual, so the
    // multilingual record must be reached directly (an array wrapper lets the
    // recursion descend before hitting the locale-keyed object).
    const obj = [{ es: 'B', en: 'A' }, { fr: 'C', en: 'D' }]
    expect(getAvailableLocales(obj)).toEqual(['en', 'es', 'fr'])
  })
})

// ─── isParameterTableSchema and friends ──────────────────────────────────────

describe('isParameterTableSchema', () => {
  test('true only for object-with-properties non-array schemas', () => {
    expect(isParameterTableSchema({ type: 'object', properties: { a: {} } })).toBe(true)
    expect(isParameterTableSchema({ type: 'array', items: {} })).toBe(false)
    expect(isParameterTableSchema({ type: 'object' })).toBe(false)
    expect(isParameterTableSchema(null)).toBe(false)
  })
})

describe('isParameterTableAutomationConfig', () => {
  test('uses flag or get_list response schema', () => {
    expect(isParameterTableAutomationConfig({ isParameterTable: true })).toBe(true)
    expect(
      isParameterTableAutomationConfig({
        get_list: { response_schema: { type: 'object', properties: { a: {} } } },
      }),
    ).toBe(true)
    expect(isParameterTableAutomationConfig({})).toBe(false)
  })
})

describe('getListResponseRowProperties', () => {
  test('returns null without response schema', () => {
    expect(getListResponseRowProperties(null)).toBeNull()
    expect(getListResponseRowProperties({ get_list: {} })).toBeNull()
  })
  test('returns array items props', () => {
    const cfg = {
      get_list: {
        response_schema: {
          type: 'array',
          items: { properties: { a: {} }, required: ['a'] },
        },
      },
    }
    expect(getListResponseRowProperties(cfg)).toEqual({
      properties: { a: {} },
      required: ['a'],
      order: null,
    })
  })
  test('returns object props for parameter tables', () => {
    const cfg = {
      get_list: { response_schema: { type: 'object', properties: { a: {} } } },
    }
    expect(getListResponseRowProperties(cfg)).toEqual({
      properties: { a: {} },
      required: [],
      order: null,
    })
  })
  test("surfaces the schema's declared column order", () => {
    const onItems = {
      get_list: {
        response_schema: {
          type: 'array',
          items: { properties: { a: {}, b: {} }, required: [], order: ['b', 'a'] },
        },
      },
    }
    expect(getListResponseRowProperties(onItems)!.order).toEqual(['b', 'a'])

    // Also when written one level up, beside `description`.
    const onTable = {
      get_list: {
        response_schema: {
          type: 'array',
          order: ['b', 'a'],
          items: { properties: { a: {}, b: {} }, required: [] },
        },
      },
    }
    expect(getListResponseRowProperties(onTable)!.order).toEqual(['b', 'a'])
  })
})

describe('normalizeGetListResponseToRows', () => {
  const arrayCfg = {
    get_list: {
      response_schema: { type: 'array', items: { properties: { a: {} } } },
    },
  }
  test('handles null, array, primitives', () => {
    expect(normalizeGetListResponseToRows(null, arrayCfg)).toEqual([])
    expect(normalizeGetListResponseToRows([{ a: 1 }], arrayCfg)).toEqual([{ a: 1 }])
    expect(normalizeGetListResponseToRows(42, arrayCfg)).toEqual([])
  })
  test('unwraps results/data/items envelopes', () => {
    expect(normalizeGetListResponseToRows({ results: [{ a: 1 }] }, arrayCfg)).toEqual([
      { a: 1 },
    ])
    expect(normalizeGetListResponseToRows({ data: [{ b: 2 }] }, arrayCfg)).toEqual([
      { b: 2 },
    ])
  })
  test('wraps single object for parameter tables', () => {
    const paramCfg = {
      get_list: { response_schema: { type: 'object', properties: { a: {} } } },
    }
    expect(normalizeGetListResponseToRows({ a: 1 }, paramCfg)).toEqual([{ a: 1 }])
  })
  test('wraps single object for array tables when not paginated envelope', () => {
    expect(normalizeGetListResponseToRows({ a: 1 }, arrayCfg)).toEqual([{ a: 1 }])
  })
})

describe('isAllowLoadFromDbDisabled / isParameterPropertySchemaVisible', () => {
  test('allow_load_from_db', () => {
    expect(isAllowLoadFromDbDisabled({ allow_load_from_db: false })).toBe(true)
    expect(isAllowLoadFromDbDisabled({ allow_load_from_db: true })).toBe(false)
    expect(isAllowLoadFromDbDisabled(null)).toBeFalsy()
    expect(isAllowLoadFromDbDisabled({})).toBe(false)
  })
  test('visible', () => {
    expect(isParameterPropertySchemaVisible({ visible: false })).toBe(false)
    expect(isParameterPropertySchemaVisible({ visible: true })).toBe(true)
    expect(isParameterPropertySchemaVisible({})).toBe(true)
    expect(isParameterPropertySchemaVisible(null)).toBe(true)
  })
})

describe('normalizeJsonSchemaPropertyTypeForUi', () => {
  test('formats and compound types', () => {
    expect(normalizeJsonSchemaPropertyTypeForUi(null)).toBe('string')
    expect(normalizeJsonSchemaPropertyTypeForUi({ format: 'date' })).toBe('date')
    expect(normalizeJsonSchemaPropertyTypeForUi({ format: 'date-time' })).toBe('datetime')
    expect(normalizeJsonSchemaPropertyTypeForUi({ format: 'time' })).toBe('time')
    expect(normalizeJsonSchemaPropertyTypeForUi({ type: ['integer', 'null'] })).toBe('number')
    expect(normalizeJsonSchemaPropertyTypeForUi({ type: 'boolean' })).toBe('boolean')
    expect(normalizeJsonSchemaPropertyTypeForUi({ type: 'string' })).toBe('string')
    expect(normalizeJsonSchemaPropertyTypeForUi({ type: 'object' })).toBe('string')
  })
})

// ─── Instance / solution schema roots ────────────────────────────────────────

describe('getInstanceSchemaRootForTables / getSolutionSchemaRootForTables', () => {
  test('instance variants', () => {
    expect(getInstanceSchemaRootForTables(null)).toBeNull()
    const withInstance = { instance: { properties: { a: {} } } }
    expect(getInstanceSchemaRootForTables(withInstance)).toBe(withInstance.instance)
    const withRoot = { properties: { b: {} } }
    expect(getInstanceSchemaRootForTables(withRoot)).toBe(withRoot)
    expect(getInstanceSchemaRootForTables({ foo: 1 })).toBeNull()
  })
  test('solution variants', () => {
    expect(getSolutionSchemaRootForTables(null)).toBeNull()
    const withSolution = { solution: { properties: { a: {} } } }
    expect(getSolutionSchemaRootForTables(withSolution)).toBe(withSolution.solution)
    const withRoot = { properties: { b: {} } }
    expect(getSolutionSchemaRootForTables(withRoot)).toBe(withRoot)
    expect(getSolutionSchemaRootForTables({ foo: 1 })).toBeNull()
  })
})

describe('normalizeTableNameForEtlLookup', () => {
  test('handles empty, spaces, dashes, camelCase', () => {
    expect(normalizeTableNameForEtlLookup('')).toBe('')
    expect(normalizeTableNameForEtlLookup('My Table')).toBe('my_table')
    expect(normalizeTableNameForEtlLookup('my-table')).toBe('my_table')
    expect(normalizeTableNameForEtlLookup('myTable')).toBe('my_table')
    expect(normalizeTableNameForEtlLookup('ALLCAPS')).toBe('allcaps')
  })
})

describe('getInstanceTableJsonSchemaForKey / getSolutionTableJsonSchemaForKey', () => {
  const instanceSchema = {
    instance: { properties: { my_table: { type: 'array' }, 'other-table': { type: 'object' } } },
  }
  const solutionSchema = {
    solution: { properties: { sol_table: { type: 'array' } } },
  }
  test('exact and normalized lookups for instance', () => {
    expect(getInstanceTableJsonSchemaForKey('', instanceSchema)).toBeNull()
    expect(getInstanceTableJsonSchemaForKey('my_table', instanceSchema)).toEqual({
      type: 'array',
    })
    // normalized match (dash vs underscore)
    expect(getInstanceTableJsonSchemaForKey('other_table', instanceSchema)).toEqual({
      type: 'object',
    })
    expect(getInstanceTableJsonSchemaForKey('nope', instanceSchema)).toBeNull()
    expect(getInstanceTableJsonSchemaForKey('x', {})).toBeNull()
  })
  test('solution lookups', () => {
    expect(getSolutionTableJsonSchemaForKey('', solutionSchema)).toBeNull()
    expect(getSolutionTableJsonSchemaForKey('sol_table', solutionSchema)).toEqual({
      type: 'array',
    })
    expect(getSolutionTableJsonSchemaForKey('nope', solutionSchema)).toBeNull()
  })
})

describe('getInstanceTableSchemaColumns', () => {
  test('handles array, object, and invalid schemas', () => {
    expect(getInstanceTableSchemaColumns(null)).toBeUndefined()
    expect(
      getInstanceTableSchemaColumns({ items: { properties: { a: {}, b: {} } } }),
    ).toEqual(['a', 'b'])
    expect(getInstanceTableSchemaColumns({ properties: { c: {} } })).toEqual(['c'])
    expect(getInstanceTableSchemaColumns({ type: 'string' })).toBeUndefined()
  })
})

describe('getMasterJoinedDisplayColumns', () => {
  test('collects columns_to_join targets', () => {
    expect(getMasterJoinedDisplayColumns(null)).toEqual([])
    const cfg = {
      get_list: {
        response_schema: {
          type: 'array',
          items: {
            properties: {
              factoria_id: { columns_to_join: ['factoria', 'codigo'] },
              puerto_id: { columnsToJoin: ['puerto'] },
              plain: { type: 'string' },
            },
          },
        },
      },
    }
    expect(getMasterJoinedDisplayColumns(cfg)).toEqual(['factoria', 'codigo', 'puerto'])
  })
})

describe('buildLowercasedKeyMap', () => {
  test('lowercases keys', () => {
    const map = buildLowercasedKeyMap({ Name: 'x', AGE: 1 })
    expect(map.get('name')).toBe('x')
    expect(map.get('age')).toBe(1)
    expect(buildLowercasedKeyMap(null).size).toBe(0)
  })
})

describe('resolveComparableLowercasedKeys', () => {
  test('uses allowedColumns and excludes ignored/excluded keys', () => {
    const result = resolveComparableLowercasedKeys({
      allowedColumns: ['Name', 'id', 'FactoriaId'],
      excludedKeys: new Set(['FactoriaId']),
    })
    expect(result).toContain('name')
    expect(result).not.toContain('id')
    expect(result).not.toContain('factoriaid')
  })
  test('uses union of row keys when no allowedColumns', () => {
    const result = resolveComparableLowercasedKeys({
      row1: { A: 1, created_at: 'x' },
      row2: { B: 2 },
    })
    expect(result.sort()).toEqual(['a', 'b'])
  })
})

// ─── pickInstanceDataForEtlPayload ───────────────────────────────────────────

describe('pickInstanceDataForEtlPayload', () => {
  const instanceSchema = { instance: { properties: { areas: {}, shared: {} } } }
  const solutionSchema = { solution: { properties: { result: {}, shared: {} } } }
  test('returns empty for invalid data', () => {
    expect(pickInstanceDataForEtlPayload(null, instanceSchema)).toEqual({})
  })
  test('keeps __metadata__, skips other __keys, drops solution-only keys', () => {
    const data = {
      __metadata__: { v: 1 },
      __other__: { v: 2 },
      areas: [1],
      shared: [2],
      result: [3],
    }
    const out = pickInstanceDataForEtlPayload(data, instanceSchema, solutionSchema)
    expect(out.__metadata__).toEqual({ v: 1 })
    expect(out.__other__).toBeUndefined()
    expect(out.areas).toEqual([1])
    expect(out.shared).toEqual([2])
    expect(out.result).toBeUndefined()
  })
})

describe('isMasterDataParameterObjectTable', () => {
  test('uses automation config or instance schema', () => {
    expect(isMasterDataParameterObjectTable('t', null, null)).toBe(false)
    expect(
      isMasterDataParameterObjectTable('t', { isParameterTable: true }, null),
    ).toBe(true)
    const instanceSchema = {
      instance: { properties: { t: { type: 'object', properties: { a: {} } } } },
    }
    expect(
      isMasterDataParameterObjectTable('t', { foo: 1 }, instanceSchema),
    ).toBe(true)
  })
})

describe('filterParameterObjectByVisibleProperties', () => {
  test('drops invisible props, keeps __keys', () => {
    const instanceSchema = {
      instance: {
        properties: {
          params: { properties: { a: { visible: true }, b: { visible: false } } },
        },
      },
    }
    const objectData = { a: 1, b: 2, c: { visible: false }, d: 4, __meta: 'x' }
    const out = filterParameterObjectByVisibleProperties(objectData, 'params', instanceSchema)
    expect(out.a).toBe(1)
    expect(out.b).toBeUndefined()
    expect(out.c).toBeUndefined()
    expect(out.d).toBe(4)
    expect(out.__meta).toBe('x')
  })
  test('returns empty for invalid input', () => {
    expect(filterParameterObjectByVisibleProperties(null as any, 't', {})).toEqual({})
  })
})

describe('stripInvisibleParameterPropertiesFromInstanceData', () => {
  test('filters parameter-object tables only', () => {
    const instanceSchema = {
      instance: {
        properties: {
          params: { type: 'object', properties: { a: { visible: true }, b: { visible: false } } },
          arr: { type: 'array', items: {} },
        },
      },
    }
    const data = {
      params: { a: 1, b: 2 },
      arr: [{ x: 1 }],
    }
    const out = stripInvisibleParameterPropertiesFromInstanceData(data, instanceSchema)
    expect(out.params).toEqual({ a: 1 })
    expect(out.arr).toEqual([{ x: 1 }])
  })
  test('returns clone when no root props', () => {
    const data = { a: 1 }
    expect(stripInvisibleParameterPropertiesFromInstanceData(data, {})).toEqual({ a: 1 })
    expect(stripInvisibleParameterPropertiesFromInstanceData(null as any, {})).toBeNull()
  })
})

describe('stripFrontendRowIdsFromInstanceData', () => {
  const instanceSchema = {
    properties: {
      products: {
        type: 'array',
        items: { properties: { name: { type: 'string' }, qty: { type: 'number' } } },
      },
      Stations: {
        type: 'array',
        items: { properties: { id: { type: 'integer' }, name: { type: 'string' } } },
      },
      params: { type: 'object', properties: { id: { type: 'string' }, a: {} } },
    },
  }

  test('removes UI row ids from tables whose schema has no id column', () => {
    const data = {
      products: [
        { id: 'products_0_1a2b3c4d5e6f', name: 'A', qty: 1 },
        { id: 'products_9f8e7d6c5b4a', name: 'B', qty: 2 },
      ],
    }
    const out = stripFrontendRowIdsFromInstanceData(data, instanceSchema)
    expect(out.products).toEqual([
      { name: 'A', qty: 1 },
      { name: 'B', qty: 2 },
    ])
  })

  test('keeps id when the table schema declares it (key matched case-insensitively)', () => {
    const data = { stations: [{ id: 7, name: 'S1' }] }
    const out = stripFrontendRowIdsFromInstanceData(data, instanceSchema)
    expect(out.stations).toEqual([{ id: 7, name: 'S1' }])
  })

  test('removes generated ids even when the table schema declares id', () => {
    const data = {
      stations: [
        { id: 7, name: 'S1' },
        { id: 'stations_1_1a2b3c4d5e6f', name: 'S2' },
        { id: 'stations_abcdef012345', name: 'S3' },
      ],
    }
    const out = stripFrontendRowIdsFromInstanceData(data, instanceSchema)
    expect(out.stations).toEqual([
      { id: 7, name: 'S1' },
      { name: 'S2' },
      { name: 'S3' },
    ])
  })

  test('leaves parameter objects and tables missing from the schema untouched', () => {
    const data = {
      params: { id: 'p', a: 1 },
      unknown: [{ id: 'x', v: 1 }],
    }
    const out = stripFrontendRowIdsFromInstanceData(data, instanceSchema)
    expect(out.params).toEqual({ id: 'p', a: 1 })
    expect(out.unknown).toEqual([{ id: 'x', v: 1 }])
  })

  test('removes generated ids from tables with no known schema', () => {
    const data = { unknown: [{ id: 'unknown_0_1a2b3c4d5e6f', v: 1 }, { id: 'x', v: 2 }] }
    expect(stripFrontendRowIdsFromInstanceData(data, instanceSchema).unknown).toEqual([
      { v: 1 },
      { id: 'x', v: 2 },
    ])
    expect(stripFrontendRowIdsFromInstanceData(data, null).unknown).toEqual([
      { v: 1 },
      { id: 'x', v: 2 },
    ])
  })

  test('does not mutate the input data', () => {
    const row = { id: 'products_0_abc', name: 'A', qty: 1 }
    const data = { products: [row] }
    stripFrontendRowIdsFromInstanceData(data, instanceSchema)
    expect(row.id).toBe('products_0_abc')
    expect(data.products[0]).toBe(row)
  })

  test('handles empty values', () => {
    expect(stripFrontendRowIdsFromInstanceData(null as any, instanceSchema)).toBeNull()
    expect(stripFrontendRowIdsFromInstanceData({ products: [] }, instanceSchema)).toEqual({
      products: [],
    })
    expect(stripFrontendRowIdsFromInstanceData({ products: [{ id: 'x' }] }, null)).toEqual({
      products: [{ id: 'x' }],
    })
  })
})

describe('normalizeMasterListToParameterRows', () => {
  test('returns empty for empty data', () => {
    expect(normalizeMasterListToParameterRows([], {})).toEqual([])
  })
  test('key/value rows (multi-row with name)', () => {
    const data = [
      { name: 'p1', value: 10 },
      { name: 'p2', value: 20 },
    ]
    const out = normalizeMasterListToParameterRows(data, {})
    expect(out).toEqual([
      { id: 'p1', parameter: 'p1', value: 10 },
      { id: 'p2', parameter: 'p2', value: 20 },
    ])
  })
  test('single object row expands to per-key rows respecting visibility', () => {
    const cfg = {
      get_list: {
        response_schema: {
          type: 'object',
          properties: { a: { visible: true }, b: { visible: false } },
        },
      },
    }
    const out = normalizeMasterListToParameterRows([{ a: 1, b: 2, id: 9 }], cfg)
    expect(out).toEqual([{ id: 'a', parameter: 'a', value: 1 }])
  })
  test('generic multi-row fallback', () => {
    const out = normalizeMasterListToParameterRows([{ value: 1 }, { value: 2 }], {})
    expect(out[0].parameter).toBe('0')
    expect(out[1].value).toBe(2)
  })
})

describe('parameterRowsToParameterObject', () => {
  test('builds object keyed by parameter/name/key/id', () => {
    const rows = [
      { parameter: 'a', value: 1 },
      { name: 'b', value: 2 },
      { id: 'c', value: 3 },
      null,
      { value: 4 },
    ]
    expect(parameterRowsToParameterObject(rows as any)).toEqual({ a: 1, b: 2, c: 3 })
    expect(parameterRowsToParameterObject(null as any)).toEqual({})
  })
})

// ─── transformJsonSchemaToAutomationFormat ───────────────────────────────────

describe('transformJsonSchemaToAutomationFormat', () => {
  test('returns empty when no properties', () => {
    expect(transformJsonSchemaToAutomationFormat(null, null, 'instance')).toEqual({})
  })
  test('builds array tables, parameter tables and checks', () => {
    const schema = {
      properties: {
        rows: { type: 'array', items: { properties: { a: { type: 'string' } } } },
        params: { type: 'object', properties: { p: { type: 'integer', title: 'P' } }, title: 'Params' },
      },
    }
    const checksSchema = {
      properties: {
        chk: { type: 'array', items: { type: 'string', title: 'C' }, is_warning: true },
      },
    }
    const result = transformJsonSchemaToAutomationFormat(schema, checksSchema, 'instance')
    expect(result.rows.group).toBe('input-tables')
    expect(result.rows.get_list.response_schema.type).toBe('array')
    expect(result.params.isParameterTable).toBe(true)
    expect(result.params.get_list.response_schema.properties.p.type).toBe('number')
    expect(result.chk.group).toBe('validations')
    expect(result.chk.is_warning).toBe(true)
    expect(result.chk.isPrimitiveArray).toBe(true)
  })
  test('names an array table with its schema title, or its key in words', () => {
    const schema = {
      properties: {
        plants: {
          type: 'array',
          title: { en: 'Plants', es: 'Plantas' },
          items: { properties: { code: { type: 'string' } } },
        },
        unit_costs: {
          type: 'array',
          title: 'Costs',
          items: { properties: { value: { type: 'number' } } },
        },
        work_orders: { type: 'array', items: { properties: { id: { type: 'string' } } } },
      },
    }
    const result = transformJsonSchemaToAutomationFormat(schema, null, 'instance')
    expect(result.plants._originalTitle).toEqual({ en: 'Plants', es: 'Plantas' })
    expect(result.unit_costs.title).toBe('Costs')
    expect(result.work_orders.title).toBe('Work Orders')
    expect(resolveTableConfigTitles(result, 'es').plants.title).toBe('Plantas')
  })
  test('leaves out array and parameter tables declared visible: false', () => {
    const schema = {
      properties: {
        shown: { type: 'array', items: { properties: { a: { type: 'string' } } } },
        explicitlyShown: {
          type: 'array',
          visible: true,
          items: { properties: { a: { type: 'string' } } },
        },
        hiddenRows: {
          type: 'array',
          visible: false,
          items: { properties: { a: { type: 'string' } } },
        },
        hiddenParams: {
          type: 'object',
          visible: false,
          properties: { p: { type: 'integer' } },
        },
      },
    }
    const result = transformJsonSchemaToAutomationFormat(schema, null, 'solution')
    expect(Object.keys(result).sort()).toEqual(['explicitlyShown', 'shown'])
  })
  test('a foreign key to another table of the schema hides behind the columns it joins', () => {
    const schema = {
      properties: {
        buildings: {
          type: 'array',
          items: {
            properties: {
              building_code: { type: 'integer' },
              name: { type: 'string' },
            },
          },
        },
        rooms: {
          type: 'array',
          items: {
            properties: {
              room_code: { type: 'integer' },
              building_code: {
                type: 'integer',
                join_key: 'buildings.building_code',
                columns_to_join: ['building_name'],
              },
              building_name: {
                type: 'string',
                readOnly: true,
                join_from: 'buildings.name',
              },
            },
          },
        },
      },
    }
    const { properties } =
      transformJsonSchemaToAutomationFormat(schema, null, 'solution').rooms.get_list
        .response_schema.items
    expect(properties.room_code).not.toHaveProperty('isForeignKey')
    expect(properties.building_code).toMatchObject({
      isForeignKey: true,
      hidden: true,
      columnsToJoin: ['building_name'],
      joinKey: 'buildings.building_code',
    })
    expect(properties.building_name).toMatchObject({
      joinFrom: 'buildings.name',
      isDependentField: true,
      isMainSelector: true,
      foreignKeyField: 'building_code',
      foreignKeyJoinKey: 'buildings.building_code',
    })
  })
})

describe('joinPropertiesOf', () => {
  const properties = {
    plant_code: {
      type: 'string',
      join_key: 'plants.code',
      columns_to_join: ['plant_code_shown', 'plant_name'],
    },
    plant_code_shown: { type: 'string', join_from: 'plants.code', frontendReadOnly: true },
    plant_name: {
      type: 'string',
      join_from: 'plants.name',
      value_none: { title: { en: 'All', es: 'Todas' } },
    },
    quantity: { type: 'number' },
  }

  test('the selector of a foreign key is its first joined column that can be edited', () => {
    expect(joinPropertiesOf('plant_name', properties.plant_name, properties)).toMatchObject({
      isMainSelector: true,
      valueNone: { title: { en: 'All', es: 'Todas' } },
    })
    expect(
      joinPropertiesOf('plant_code_shown', properties.plant_code_shown, properties),
    ).toMatchObject({ isDependentField: true, isMainSelector: false })
  })

  test('a column without a join has no join metadata', () => {
    expect(joinPropertiesOf('quantity', properties.quantity, properties)).toEqual({})
  })
})

describe('isTableSchemaVisible', () => {
  test('is false only for an explicit visible: false', () => {
    expect(isTableSchemaVisible({ type: 'array', visible: false })).toBe(false)
    expect(isTableSchemaVisible({ type: 'array', visible: true })).toBe(true)
    expect(isTableSchemaVisible({ type: 'array' })).toBe(true)
    expect(isTableSchemaVisible(undefined)).toBe(true)
  })
})

// ─── displayValueMatchesValueNone ────────────────────────────────────────────

describe('displayValueMatchesValueNone', () => {
  test('matches multilingual or string value_none titles', () => {
    expect(displayValueMatchesValueNone('ALL', { valueNone: { title: { en: 'ALL', es: 'TODOS' } } })).toBe(
      true,
    )
    expect(displayValueMatchesValueNone('todos', { value_none: { title: { es: 'TODOS' } } })).toBe(true)
    expect(displayValueMatchesValueNone('Other', { valueNone: { title: 'ALL' } })).toBe(false)
    expect(displayValueMatchesValueNone(null, { valueNone: { title: 'ALL' } })).toBe(false)
    expect(displayValueMatchesValueNone('ALL', null)).toBe(false)
    expect(displayValueMatchesValueNone('ALL', {})).toBe(false)
  })
})

// ─── resolveDisplayValuesToFkIds (async) ─────────────────────────────────────

describe('resolveDisplayValuesToFkIds', () => {
  const tableConfig = {
    get_list: {
      response_schema: {
        type: 'array',
        items: {
          properties: {
            factoria_id: { columnsToJoin: ['factoria'] },
            factoria: {
              joinFrom: 'factorias.nombre',
              isDependentField: true,
              valueNone: { title: { en: 'ALL' } },
            },
            plain: { type: 'string' },
          },
        },
      },
    },
  }
  const loadTableData = async (table: string) => {
    if (table === 'factorias') {
      return [{ id: 7, nombre: 'Factoria Uno' }]
    }
    return []
  }
  test('returns shallow copy when no properties', async () => {
    const payload = { a: 1 }
    const out = await resolveDisplayValuesToFkIds(payload, {}, loadTableData)
    expect(out).toEqual({ a: 1 })
    expect(out).not.toBe(payload)
  })
  test('resolves display value to FK id', async () => {
    const out = await resolveDisplayValuesToFkIds(
      { factoria: 'Factoria Uno', plain: 'x' },
      tableConfig,
      loadTableData,
    )
    expect(out.factoria_id).toBe(7)
    expect(out.factoria).toBeUndefined()
    expect(out.plain).toBe('x')
  })
  test('value_none sets FK null', async () => {
    const out = await resolveDisplayValuesToFkIds({ factoria: 'ALL' }, tableConfig, loadTableData)
    expect(out.factoria_id).toBeNull()
    expect(out.factoria).toBeUndefined()
  })
  test('empty display sets FK null', async () => {
    const out = await resolveDisplayValuesToFkIds({ factoria: '' }, tableConfig, loadTableData)
    expect(out.factoria_id).toBeNull()
  })
  test('with changedFields, keeps the stored FK of an unchanged display field', async () => {
    const out = await resolveDisplayValuesToFkIds(
      { factoria_id: 42, factoria: 'Factoria Uno', plain: 'y' },
      tableConfig,
      loadTableData,
      { changedFields: ['plain'] },
    )
    expect(out).toEqual({ factoria_id: 42, plain: 'y' })
  })
  test('with changedFields, keeps the stored FK when the display field is empty', async () => {
    const out = await resolveDisplayValuesToFkIds(
      { factoria_id: 42, factoria: null },
      tableConfig,
      loadTableData,
      { changedFields: [] },
    )
    expect(out).toEqual({ factoria_id: 42 })
  })
  test('with changedFields, resolves a changed display field', async () => {
    const out = await resolveDisplayValuesToFkIds(
      { factoria_id: 42, factoria: 'Factoria Uno' },
      tableConfig,
      loadTableData,
      { changedFields: ['factoria'] },
    )
    expect(out).toEqual({ factoria_id: 7 })
  })
  test('with a join key on the FK, sends that column of the matching row', async () => {
    const config = {
      get_list: {
        response_schema: {
          type: 'array',
          items: {
            properties: {
              origin_code: { columnsToJoin: ['origin'], joinKey: 'buildings.building_code' },
              origin: { joinFrom: 'buildings.name', isDependentField: true },
            },
          },
        },
      },
    }
    const load = async () => [
      { id: 19, building_code: 7, name: 'South' },
      { id: 4, building_code: 19, name: 'North' },
    ]
    const out = await resolveDisplayValuesToFkIds({ origin: 'North' }, config, load)
    expect(out).toEqual({ origin_code: 19 })
  })
  test('with changedFields, sends a changed FK as edited', async () => {
    const out = await resolveDisplayValuesToFkIds(
      { factoria_id: 9, factoria: 'Factoria Uno' },
      tableConfig,
      loadTableData,
      { changedFields: ['factoria_id'] },
    )
    expect(out).toEqual({ factoria_id: 9 })
  })
})

// ─── getExecutionConfigFromSchemaConfig ──────────────────────────────────────

describe('getExecutionConfigFromSchemaConfig', () => {
  test('returns null for invalid config', () => {
    expect(getExecutionConfigFromSchemaConfig(null)).toBeNull()
    expect(getExecutionConfigFromSchemaConfig({})).toBeNull()
  })
  test('builds solver config and config fields', () => {
    const schemaConfig = {
      properties: {
        solver: { enum: ['cbc', 'gurobi'], default: 'gurobi' },
        msg: { type: 'string' },
        timeLimit: { type: 'number', minutes: true },
        otherTime: { type: 'integer' },
        mode: { type: 'string', enum: ['a', 'b'] },
        flag: { type: 'boolean', default: false },
      },
    }
    const result = getExecutionConfigFromSchemaConfig(schemaConfig)!
    expect(result.executionSolvers).toEqual(['cbc', 'gurobi'])
    expect(result.solverConfig.defaultSolver).toBe('gurobi')
    const keys = result.configFields.map((f) => f.key)
    expect(keys).not.toContain('solver')
    expect(keys).not.toContain('msg')
    const timeLimit = result.configFields.find((f) => f.key === 'timeLimit')!
    expect(timeLimit.minutes).toBe(true)
    expect(timeLimit.suffix).toBe('configParams.minutesSuffix')
    const mode = result.configFields.find((f) => f.key === 'mode')!
    expect(mode.type).toBe('select')
    expect(mode.options).toEqual([
      { value: 'a', label: 'a' },
      { value: 'b', label: 'b' },
    ])
    const flag = result.configFields.find((f) => f.key === 'flag')!
    expect(flag.type).toBe('boolean')
    expect(flag.default).toBe(false)
  })
  test('default solver when no solver prop', () => {
    const result = getExecutionConfigFromSchemaConfig({ properties: { x: { type: 'string' } } })!
    expect(result.solverConfig.defaultSolver).toBe('MIPModel.gurobi')
  })
  test('carries required and date-format fields', () => {
    const schemaConfig = {
      properties: {
        horizon_days: { type: 'integer', default: 1 },
        date: { type: ['string', 'null'], format: 'date' },
        n_scenarios: { type: 'integer' },
        plain: { type: 'string' },
      },
      required: ['n_scenarios'],
    }
    const fields = getExecutionConfigFromSchemaConfig(schemaConfig)!.configFields
    const byKey = Object.fromEntries(fields.map((f) => [f.key, f]))

    // Only the root `required` list marks a field as mandatory.
    expect(byKey.n_scenarios.required).toBe(true)
    expect(byKey.horizon_days.required).toBeUndefined()

    // `format: date` is what tells a date apart from any other string.
    expect(byKey.date.type).toBe('date')
    expect(byKey.plain.type).toBe('text')
  })
  test('join_from makes the field a select fed by that frontend-automation table', () => {
    const fields = getExecutionConfigFromSchemaConfig({
      properties: {
        plant_id: { type: 'integer', join_from: 'plants.name' },
      },
      required: ['plant_id'],
    })!.configFields

    expect(fields[0]).toMatchObject({
      key: 'plant_id',
      type: 'select',
      joinFrom: 'plants.name',
      required: true,
    })
  })
  test('an array with join_from or items.enum is a select of several', () => {
    const fields = getExecutionConfigFromSchemaConfig({
      properties: {
        product_ids: {
          type: 'array',
          items: { type: 'integer' },
          join_from: 'products.code',
        },
        shifts: { type: 'array', items: { type: 'string', enum: ['day', 'night'] } },
        notes: { type: 'array', items: { type: 'string' } },
      },
    })!.configFields
    const byKey = Object.fromEntries(fields.map((f) => [f.key, f]))

    expect(byKey.product_ids).toMatchObject({
      type: 'select',
      multiple: true,
      joinFrom: 'products.code',
    })
    expect(byKey.shifts).toMatchObject({
      type: 'select',
      multiple: true,
      options: [
        { value: 'day', label: 'day' },
        { value: 'night', label: 'night' },
      ],
    })
    // Without options to pick from, an array is not a select.
    expect(byKey.notes.type).toBe('text')
    expect(byKey.notes.multiple).toBeUndefined()
  })
  test('ignores a join_from that is not <table>.<column>', () => {
    const fields = getExecutionConfigFromSchemaConfig({
      properties: { plant_id: { type: 'integer', join_from: 'plants' } },
    })!.configFields

    expect(fields[0].type).toBe('number')
    expect(fields[0].joinFrom).toBeUndefined()
  })
})

// ─── mergeAppConfigFields ────────────────────────────────────────────────────

describe('mergeAppConfigFields', () => {
  const schemaFields = getExecutionConfigFromSchemaConfig({
    properties: {
      solver: { enum: ['mip.gurobi'] },
      timeLimit: { type: 'number' },
      gapRel: { type: 'number' },
      cornflow: { type: 'boolean' },
      region: { type: 'string' },
    },
    required: ['region'],
  })!.configFields

  const gapRelFromInstance = {
    key: 'gapRel',
    title: 'configParams.gapRel',
    type: 'float',
    source: 'parameters',
    param: 'gap',
    lookupType: 'arrayByValue',
    lookupParam: 'PARAM_ID',
    lookupValue: 'VALUE',
  }

  test('an app field with a source wins over the schema field with the same key', () => {
    const merged = mergeAppConfigFields(schemaFields, [gapRelFromInstance])

    expect(merged.find((f) => f.key === 'gapRel')).toMatchObject(
      gapRelFromInstance,
    )
  })

  test('an app field with a default wins over the schema field with the same key', () => {
    const merged = mergeAppConfigFields(schemaFields, [
      {
        key: 'cornflow',
        title: 'configParams.cornflow',
        type: 'boolean',
        default: true,
      },
    ])

    expect(merged.find((f) => f.key === 'cornflow')!.default).toBe(true)
  })

  test('keeps the schema properties the app field does not set', () => {
    const merged = mergeAppConfigFields(schemaFields, [
      {
        key: 'region',
        title: 'configParams.region',
        type: 'text',
        default: 'north',
      },
    ])

    expect(merged.find((f) => f.key === 'region')).toMatchObject({
      default: 'north',
      type: 'text',
      required: true,
    })
  })

  test('keeps an app field with a source the schema has no property for', () => {
    const timeLimit3 = {
      key: 'phaseTimeLimit',
      title: 'configParams.phaseTimeLimit',
      type: 'number',
      source: 'parameters',
      param: 'time_limit',
    }

    const merged = mergeAppConfigFields(schemaFields, [timeLimit3])

    expect(merged.map((f) => f.key)).toEqual([
      'timeLimit',
      'gapRel',
      'cornflow',
      'region',
      'phaseTimeLimit',
    ])
    expect(merged.at(-1)).toEqual(timeLimit3)
  })

  test('app fields without a source or a default give way to the schema', () => {
    const merged = mergeAppConfigFields(schemaFields, [
      { key: 'timeLimit', title: 'app.timeLimit', type: 'number' },
      { key: 'onlyInApp', title: 'app.onlyInApp', type: 'text' },
    ])

    expect(merged).toEqual(schemaFields)
  })

  test('returns the schema fields when the app declares none', () => {
    expect(mergeAppConfigFields(schemaFields, undefined)).toEqual(schemaFields)
  })
})

// ─── Load filters ────────────────────────────────────────────────────────────

describe('getLoadFilterFields', () => {
  const query = {
    type: 'object',
    properties: {
      plant: {
        type: 'integer',
        join_from: 'plants.name',
        title: { en: 'Plant', es: 'Planta' },
      },
      start_date: { type: 'string', format: 'date', title: 'Start date' },
      total_weeks: { type: 'integer', minimum: 1, default: 3, description: 'Weeks' },
      products: { type: 'array', items: { type: 'integer' }, join_from: 'products.code' },
      region: { type: 'string', enum: ['north', 'south'], in_config: 'region_code' },
    },
    required: ['plant', 'start_date', 'total_weeks'],
  }

  test('reads every property of the query as a load filter, in order', () => {
    expect(getLoadFilterFields(query).map((f) => f.key)).toEqual([
      'plant',
      'start_date',
      'total_weeks',
      'products',
      'region',
    ])
  })

  test('reads each property as a config schema property', () => {
    const byKey = Object.fromEntries(getLoadFilterFields(query).map((f) => [f.key, f]))

    expect(byKey.plant).toMatchObject({ type: 'select', joinFrom: 'plants.name' })
    expect(byKey.plant.multiple).toBeUndefined()
    expect(byKey.start_date.type).toBe('date')
    expect(byKey.total_weeks).toMatchObject({ type: 'number', default: 3 })
    expect(byKey.products).toMatchObject({
      type: 'select',
      multiple: true,
      joinFrom: 'products.code',
    })
    expect(byKey.region.options).toEqual([
      { value: 'north', label: 'north' },
      { value: 'south', label: 'south' },
    ])
  })

  test('the root required makes a filter required', () => {
    const required = getLoadFilterFields(query)
      .filter((f) => f.required)
      .map((f) => f.key)
    expect(required).toEqual(['plant', 'start_date', 'total_weeks'])
  })

  test('keeps the title as the label, or the description without one', () => {
    const byKey = Object.fromEntries(getLoadFilterFields(query).map((f) => [f.key, f]))

    expect(byKey.plant.label).toEqual({ en: 'Plant', es: 'Planta' })
    expect(byKey.start_date.label).toBe('Start date')
    expect(byKey.total_weeks.label).toBe('Weeks')
    expect(byKey.products.label).toBe('')
  })

  test('in_config names the execution-config key the value also goes to', () => {
    const byKey = Object.fromEntries(getLoadFilterFields(query).map((f) => [f.key, f]))

    expect(byKey.region.inConfig).toBe('region_code')
    expect(byKey.plant.inConfig).toBeUndefined()
  })

  test('a query without properties asks for nothing', () => {
    expect(getLoadFilterFields({ type: 'object', properties: {}, required: [] })).toEqual([])
    expect(getLoadFilterFields(undefined)).toEqual([])
  })
})

describe('pickLoadFilterValues', () => {
  const fields = [
    { key: 'horizon_days', title: '', type: 'number' },
    { key: 'date', title: '', type: 'date' },
  ]

  test('picks the values of the given filters only', () => {
    expect(
      pickLoadFilterValues({ horizon_days: 3, date: '2026-09-28', n_scenarios: 10 }, fields),
    ).toEqual({ horizon_days: 3, date: '2026-09-28' })
  })

  test('drops empty values instead of sending them blank', () => {
    // A loose form field cannot carry null, so an unset filter is left out and the
    // backend reads that as "not given" rather than as an empty value.
    expect(
      pickLoadFilterValues(
        { horizon_days: 1, date: null, other: undefined },
        [...fields, { key: 'other', title: '', type: 'text' }],
      ),
    ).toEqual({ horizon_days: 1 })
    expect(pickLoadFilterValues({ date: '' }, fields)).toEqual({})
    expect(pickLoadFilterValues(null, fields)).toEqual({})
    expect(pickLoadFilterValues({ date: '2026-09-28' }, null)).toEqual({})
  })

  test('sends a list of picks as it is, and leaves an empty one out', () => {
    const listFields = [{ key: 'product_ids', title: '', type: 'select', multiple: true }]
    expect(pickLoadFilterValues({ product_ids: [3, 7] }, listFields)).toEqual({
      product_ids: [3, 7],
    })
    expect(pickLoadFilterValues({ product_ids: [] }, listFields)).toEqual({})
  })

  test('keeps falsy values that are real answers', () => {
    const boolFields = [{ key: 'flag', title: '', type: 'boolean' }]
    expect(pickLoadFilterValues({ flag: false }, boolFields)).toEqual({ flag: false })
  })
})

// ─── coerceValueToJsonSchemaField / coerceSolutionDataBySchema ───────────────

describe('coerceValueToJsonSchemaField', () => {
  test('returns value when no types', () => {
    expect(coerceValueToJsonSchemaField('x', {})).toBe('x')
  })
  test('null handling with nullable types', () => {
    expect(coerceValueToJsonSchemaField('', { type: ['number', 'null'] })).toBeNull()
    expect(coerceValueToJsonSchemaField(undefined, { type: ['string', 'null'] })).toBeNull()
    expect(coerceValueToJsonSchemaField(null, { type: 'string' })).toBeNull()
  })
  test('numeric coercion', () => {
    expect(coerceValueToJsonSchemaField('12.5', { type: 'number' })).toBe(12.5)
    expect(coerceValueToJsonSchemaField('12.5', { type: 'integer' })).toBe(12)
    expect(coerceValueToJsonSchemaField(3.9, { type: 'integer' })).toBe(3)
    expect(coerceValueToJsonSchemaField(true, { type: 'number' })).toBe(1)
    expect(coerceValueToJsonSchemaField('abc', { type: 'number' })).toBe('abc')
    expect(coerceValueToJsonSchemaField('', { type: 'number' })).toBe('')
  })
  test('boolean coercion', () => {
    expect(coerceValueToJsonSchemaField('true', { type: 'boolean' })).toBe(true)
    expect(coerceValueToJsonSchemaField('0', { type: 'boolean' })).toBe(false)
    expect(coerceValueToJsonSchemaField(1, { type: 'boolean' })).toBe(true)
  })
  test('string coercion', () => {
    expect(coerceValueToJsonSchemaField(42, { type: 'string' })).toBe('42')
    expect(coerceValueToJsonSchemaField('keep', { type: 'string' })).toBe('keep')
  })
})

describe('coerceSolutionDataBySchema', () => {
  test('returns input for invalid', () => {
    expect(coerceSolutionDataBySchema(null as any, {})).toBeNull()
    expect(coerceSolutionDataBySchema({ a: 1 }, null)).toEqual({ a: 1 })
  })
  test('coerces array tables by items schema, skips __keys and non-arrays', () => {
    const solutionData = {
      __meta: { skip: true },
      result: [{ qty: '5', name: 'x' }],
      scalar: 3,
    }
    const solutionSchema = {
      properties: {
        result: { items: { properties: { qty: { type: 'integer' }, name: { type: 'string' } } } },
      },
    }
    const out = coerceSolutionDataBySchema(solutionData, solutionSchema)
    expect(out.result).toEqual([{ qty: 5, name: 'x' }])
    expect(out.__meta).toEqual({ skip: true })
    expect(out.scalar).toBe(3)
  })
})
