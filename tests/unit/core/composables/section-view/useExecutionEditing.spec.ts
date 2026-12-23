import { describe, test, expect, vi, beforeEach } from 'vitest'
import type { RecalculationController } from '@cornflow-ui/core/types/recalculation'

const { storeState, appParameters, rolesConfig } = vi.hoisted(() => ({
  storeState: { frontendConfig: null as any, getSchemaName: 'planning_a', getUser: null as any },
  rolesConfig: { analyst: { read_only_schemas: ['planning_a'] } },
  appParameters: { enableSolutionRecalculation: false } as Record<string, unknown>,
}))

vi.mock('@cornflow-ui/core/stores/general', () => ({ useGeneralStore: () => storeState }))
vi.mock('@/app/rolesConfig', () => ({ default: rolesConfig }))
vi.mock('@cornflow-ui/core/utils/appParameters', () => ({ getAppParameters: () => appParameters }))
vi.mock('@cornflow-ui/core/composables/section-view/useRecalculationController', () => ({
  useRecalculationController: () => ({}),
}))

import {
  executionEditingModeOf,
  useExecutionEditing,
} from '@cornflow-ui/core/composables/section-view/useExecutionEditing'

const replanningBlock = {
  replanning: { planning_a: { exists: true, actions: ['recalculate_kpis'] } },
}

const controller = (withReplanning: boolean) =>
  ({
    checkPlanDataAfterMasterDataChange: vi.fn(),
    runSolutionRecalculation: vi.fn(),
    buildRecalculationExecutionName: vi.fn(),
    ...(withReplanning ? { replanExecutionEdits: vi.fn() } : {}),
  }) as RecalculationController

beforeEach(() => {
  storeState.frontendConfig = null
  storeState.getSchemaName = 'planning_a'
  storeState.getUser = null
  appParameters.enableSolutionRecalculation = false
})

describe('executionEditingModeOf', () => {
  const settings = {
    actions: ['none' as const],
    defaultAction: 'none' as const,
    solutionTarget: 'solution' as const,
    republish: false,
  }

  test('a DAG with replanning replans, whatever the recalculation switch says', () => {
    for (const solutionRecalculation of [true, false]) {
      expect(
        executionEditingModeOf({ replanning: settings, canReplan: true, solutionRecalculation }),
      ).toBe('replanning')
    }
  })

  test('without replanning, the recalculation switch decides', () => {
    expect(
      executionEditingModeOf({ replanning: null, canReplan: true, solutionRecalculation: true }),
    ).toBe('recalculation')
    expect(
      executionEditingModeOf({ replanning: null, canReplan: true, solutionRecalculation: false }),
    ).toBeNull()
  })

  test('without a module that replans, the block alone changes nothing', () => {
    expect(
      executionEditingModeOf({ replanning: settings, canReplan: false, solutionRecalculation: true }),
    ).toBe('recalculation')
    expect(
      executionEditingModeOf({ replanning: settings, canReplan: false, solutionRecalculation: false }),
    ).toBeNull()
  })
})

describe('useExecutionEditing', () => {
  test('replans on the DAG with the block when the module takes the edits', () => {
    storeState.frontendConfig = replanningBlock
    const { mode, replanning } = useExecutionEditing(controller(true))
    expect(mode.value).toBe('replanning')
    expect(replanning.value?.actions).toEqual(['recalculate_kpis'])
  })

  test('a DAG without the block keeps the recalculation of the app config', () => {
    storeState.frontendConfig = replanningBlock
    storeState.getSchemaName = 'planning_b'
    appParameters.enableSolutionRecalculation = true
    expect(useExecutionEditing(controller(true)).mode.value).toBe('recalculation')
  })

  test('nothing is editable without the block nor the switch', () => {
    expect(useExecutionEditing(controller(true)).mode.value).toBeNull()
  })

  test('nothing is editable on a DAG the user only reads', () => {
    storeState.frontendConfig = replanningBlock
    appParameters.enableSolutionRecalculation = true
    storeState.getUser = { roles: [{ name: 'analyst' }] }
    expect(useExecutionEditing(controller(true)).mode.value).toBeNull()

    storeState.getSchemaName = 'planning_b'
    expect(useExecutionEditing(controller(true)).mode.value).toBe('recalculation')
  })
})
