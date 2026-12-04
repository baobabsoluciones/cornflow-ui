import { describe, test, expect } from 'vitest'
import { replanningSettingsOf } from '@cornflow-ui/core/utils/replanning'
import type { FrontendConfig } from '@cornflow-ui/core/utils/frontendConfig'

const configWith = (entry: unknown): FrontendConfig =>
  ({ replanning: { planning_a: entry } }) as unknown as FrontendConfig

describe('replanningSettingsOf', () => {
  test('reads the block of the DAG', () => {
    const config = configWith({
      exists: true,
      actions: ['none', 'recalculate_kpis', 'rerun'],
      default_action: 'recalculate_kpis',
      solution_target: 'instance',
      republish: true,
    })

    expect(replanningSettingsOf(config, 'planning_a')).toEqual({
      actions: ['none', 'recalculate_kpis', 'rerun'],
      defaultAction: 'recalculate_kpis',
      solutionTarget: 'instance',
      republish: true,
    })
  })

  test('is off without the block, for another DAG or without exists', () => {
    expect(replanningSettingsOf(null, 'planning_a')).toBeNull()
    expect(replanningSettingsOf({} as FrontendConfig, 'planning_a')).toBeNull()
    const config = configWith({ exists: true, actions: ['none'] })
    expect(replanningSettingsOf(config, 'planning_b')).toBeNull()
    expect(replanningSettingsOf(configWith({ exists: false, actions: ['none'] }), 'planning_a')).toBeNull()
    expect(replanningSettingsOf(configWith({ actions: ['none'] }), 'planning_a')).toBeNull()
  })

  test('is off when the role has no action', () => {
    expect(replanningSettingsOf(configWith({ exists: true, actions: [] }), 'planning_a')).toBeNull()
    expect(replanningSettingsOf(configWith({ exists: true }), 'planning_a')).toBeNull()
    expect(
      replanningSettingsOf(configWith({ exists: true, actions: ['solve_twice'] }), 'planning_a'),
    ).toBeNull()
  })

  test('keeps the known actions in their order and falls back for the rest', () => {
    const settings = replanningSettingsOf(
      configWith({
        exists: true,
        actions: ['rerun', 'solve_twice', 'none'],
        default_action: 'recalculate_kpis',
        solution_target: 'somewhere',
        republish: 'yes',
      }),
      'planning_a',
    )

    expect(settings).toEqual({
      actions: ['none', 'rerun'],
      defaultAction: 'none',
      solutionTarget: 'solution',
      republish: false,
    })
  })
})
