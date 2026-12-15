import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { defineComponent, h } from 'vue'

const { store } = vi.hoisted(() => ({
  store: { appConfig: { parameters: {} as Record<string, any> } },
}))
vi.mock('@cornflow-ui/core/stores/general', () => ({
  useGeneralStore: () => store,
}))

import ExecutionDetailHeader from '@cornflow-ui/core/components/project-execution/ExecutionDetailHeader.vue'
import ExecutionListItem from '@cornflow-ui/core/components/project-execution/ExecutionListItem.vue'
import ExecutionStateBadge from '@cornflow-ui/core/components/project-execution/ExecutionStateBadge.vue'
import { registerPremiumModules } from '@cornflow-ui/core/plugins/extensions'
import type { PremiumModule } from '@cornflow-ui/core/types/extension'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages: {
    en: {
      state: {
        success: 'Success',
        successMessage: 'Solved',
        error: 'Error',
        errorMessage: 'It failed',
      },
      latestPlan: {
        chip: { current: 'Current plan' },
        actions: {
          setAsCurrent: 'Mark as current plan',
          isCurrentPlan: 'It is the current plan',
        },
      },
      executionTable: {
        replanning: 'Replanning',
        loadExecution: 'Load execution',
        deleteExecution: 'Delete',
      },
      versionHistory: {
        detail: {
          serverMessage: 'Server message',
          backToList: 'Back to the list',
          downloadExcel: 'Download Excel',
        },
      },
    },
  },
})

const global = { plugins: [i18n] }

const execution = (overrides = {}) => ({
  id: 'e1',
  name: 'Plan week 43',
  description: 'Base scenario',
  state: 1,
  message: '',
  createdAt: '2026-10-21T10:30:00Z',
  userName: 'agarcia',
  userFullName: 'Ana García',
  config: {},
  solution_state: { status_code: 1 },
  ...overrides,
})

beforeEach(() => {
  store.appConfig = {
    parameters: {
      showExtraProjectExecutionColumns: { showUserFullName: true },
      executionStates: {
        '1': {
          color: 'green',
          codeKey: 'state.success',
          messageKey: 'state.successMessage',
        },
        '-1': {
          color: 'red',
          codeKey: 'state.error',
          messageKey: 'state.errorMessage',
        },
      },
      solutionStates: {},
    },
  }
})

describe('ExecutionStateBadge', () => {
  test('the chip shows the label, and the message under it when asked', () => {
    const wrapper = mount(ExecutionStateBadge, {
      props: { kind: 'execution', code: 1, showMessage: true },
      global,
    })
    expect(wrapper.find('.core-badge').text()).toBe('Success')
    expect(wrapper.find('.core-badge').attributes('title')).toBe(
      'Success — Solved',
    )
    expect(wrapper.find('.execution-state__message').text()).toBe('Solved')
  })

  test('the icon variant names the state for screen readers', () => {
    const wrapper = mount(ExecutionStateBadge, {
      props: { kind: 'execution', code: -1, variant: 'icon' },
      global,
    })
    const icon = wrapper.find('.execution-state__icon')
    expect(icon.attributes('aria-label')).toBe('Error — It failed')
    expect(icon.classes()).toContain('is-danger')
  })
})

describe('ExecutionListItem', () => {
  test('shows the name, its tags, the time and the user', () => {
    const wrapper = mount(ExecutionListItem, {
      props: {
        execution: execution({ config: { replanning: true } }),
        currentPlan: true,
      },
      global,
    })
    const text = wrapper.text()
    expect(text).toContain('Plan week 43')
    expect(text).toContain('Base scenario')
    expect(text).toContain('Current plan')
    expect(text).toContain('Replanning')
    expect(text).toContain('Ana García')
  })

  test('selecting, loading and downloading emit separately', async () => {
    const wrapper = mount(ExecutionListItem, {
      props: { execution: execution(), selected: true },
      global,
    })
    expect(
      wrapper.find('.execution-row__main').attributes('aria-current'),
    ).toBe('true')

    await wrapper.find('.execution-row__main').trigger('click')
    await wrapper.find('[data-testid="history-row-load"]').trigger('click')
    await wrapper.find('[data-testid="history-row-excel"]').trigger('click')

    expect(wrapper.emitted('select')).toHaveLength(1)
    expect(wrapper.emitted('load')).toHaveLength(1)
    expect(wrapper.emitted('excel')).toHaveLength(1)
  })

  test('offers to mark it as the current plan only when it applies', async () => {
    const candidate = mount(ExecutionListItem, {
      props: { execution: execution(), canSetCurrentPlan: true },
      global,
    })
    await candidate
      .find('[data-testid="history-row-set-current"]')
      .trigger('click')
    expect(candidate.emitted('set-current-plan')).toHaveLength(1)
    expect(candidate.emitted('select')).toBeUndefined()

    const other = mount(ExecutionListItem, {
      props: { execution: execution() },
      global,
    })
    expect(
      other.find('[data-testid="history-row-set-current"]').exists(),
    ).toBe(false)
  })

  test('keeps the actions in sight while one of them runs', () => {
    const wrapper = mount(ExecutionListItem, {
      props: { execution: execution(), loading: true },
      global,
    })
    expect(wrapper.find('.execution-row__actions').classes()).toContain(
      'is-visible',
    )
  })
})

describe('ExecutionDetailHeader', () => {
  test('shows the server message of a failed execution', () => {
    const wrapper = mount(ExecutionDetailHeader, {
      props: {
        execution: execution({
          state: -1,
          message: "Column 'capacity' not found",
        }),
      },
      global,
    })
    const alert = wrapper.find('[role="alert"]')
    expect(alert.text()).toContain('Server message')
    expect(alert.text()).toContain("Column 'capacity' not found")
  })

  test('does not show the message of an execution that worked', () => {
    const wrapper = mount(ExecutionDetailHeader, {
      props: {
        execution: execution({
          message: 'The execution has been solved correctly',
        }),
      },
      global,
    })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  test('offers to mark it as the current plan only when it applies', () => {
    const candidate = mount(ExecutionDetailHeader, {
      props: { execution: execution(), canSetCurrentPlan: true },
      global,
    })
    expect(
      candidate
        .find(
          '.execution-detail-header__actions [data-testid="history-detail-set-current"]',
        )
        .text(),
    ).toBe('Mark as current plan')

    const current = mount(ExecutionDetailHeader, {
      props: { execution: execution(), currentPlan: true },
      global,
    })
    expect(
      current.find('[data-testid="history-detail-set-current"]').exists(),
    ).toBe(false)
    expect(current.text()).toContain('Current plan')
  })

  test('each action emits its event, and back appears on narrow screens', async () => {
    const wrapper = mount(ExecutionDetailHeader, {
      props: {
        execution: execution(),
        canSetCurrentPlan: true,
        showBack: true,
      },
      global,
    })

    await wrapper.find('[data-testid="history-detail-load"]').trigger('click')
    await wrapper.find('[data-testid="history-detail-excel"]').trigger('click')
    await wrapper
      .find('[data-testid="history-detail-set-current"]')
      .trigger('click')
    await wrapper.find('[data-testid="history-detail-delete"]').trigger('click')
    await wrapper.find('.execution-detail-header__back').trigger('click')

    expect(Object.keys(wrapper.emitted())).toEqual(
      expect.arrayContaining([
        'load',
        'excel',
        'set-current-plan',
        'delete',
        'back',
      ]),
    )
  })
})

describe('premium zones of the history', () => {
  /** A module tag that shows only for the execution `e1`, with the execution's name. */
  const ModuleTag = defineComponent({
    props: { execution: { type: Object, required: true }, tone: String },
    setup: (props) => () =>
      (props.execution as { id: string }).id === 'e1'
        ? h(
            'span',
            { class: 'module-tag', 'data-tone': props.tone },
            `Tag of ${(props.execution as { name: string }).name}`,
          )
        : null,
  })
  const ModuleAction = defineComponent({
    props: { execution: { type: Object, required: true } },
    setup: () => () => h('button', { class: 'module-action' }, 'Module action'),
  })
  const moduleWithZones: PremiumModule = {
    id: 'zones',
    viewSlots: [
      { view: 'execution-history', zone: 'row-tags', component: ModuleTag, props: { tone: 'info' } },
      { view: 'execution-history', zone: 'detail-tags', component: ModuleTag },
      { view: 'execution-history', zone: 'detail-actions', component: ModuleAction },
      { view: 'execution-history', zone: 'detail-main-actions', component: ModuleAction },
      { view: 'execution-history', zone: 'row-actions', component: ModuleAction },
    ],
  }

  afterEach(() => registerPremiumModules([]))

  test('a row shows the tags and the actions a module adds, with the execution', () => {
    registerPremiumModules([moduleWithZones])
    const wrapper = mount(ExecutionListItem, {
      props: { execution: execution() },
      global,
    })
    const tag = wrapper.find('.execution-row__line .module-tag')
    expect(tag.text()).toBe('Tag of Plan week 43')
    expect(tag.attributes('data-tone')).toBe('info')
    expect(wrapper.find('.execution-row__actions .module-action').exists()).toBe(
      true,
    )
  })

  test('the detail shows the tags and the actions a module adds', () => {
    registerPremiumModules([moduleWithZones])
    const wrapper = mount(ExecutionDetailHeader, {
      props: { execution: execution() },
      global,
    })
    expect(wrapper.find('.execution-detail-header__tags .module-tag').text()).toBe(
      'Tag of Plan week 43',
    )
    expect(
      wrapper.find('.execution-detail-header__title-row .module-action').exists(),
    ).toBe(true)
    expect(
      wrapper.find('.execution-detail-header__actions .module-action').exists(),
    ).toBe(true)
  })

  test('without modules the detail has no tags line', () => {
    const wrapper = mount(ExecutionDetailHeader, {
      props: { execution: execution() },
      global,
    })
    expect(wrapper.find('.execution-detail-header__tags').exists()).toBe(false)
    expect(wrapper.find('.module-action').exists()).toBe(false)
  })

  test('a disabled module adds nothing', () => {
    registerPremiumModules([{ ...moduleWithZones, isEnabled: () => false }])
    const wrapper = mount(ExecutionListItem, {
      props: { execution: execution() },
      global,
    })
    expect(wrapper.find('.module-tag').exists()).toBe(false)
  })
})
