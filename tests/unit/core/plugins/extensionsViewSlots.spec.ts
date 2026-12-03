import { describe, test, expect, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import {
  registerPremiumModules,
  getPremiumViewSlots,
} from '@cornflow-ui/core/plugins/extensions'
import type { PremiumModule } from '@cornflow-ui/core/types/extension'

const First = defineComponent({ name: 'First', render: () => null })
const Second = defineComponent({ name: 'Second', render: () => null })
const Hidden = defineComponent({ name: 'Hidden', render: () => null })

afterEach(() => {
  registerPremiumModules([])
})

describe('getPremiumViewSlots', () => {
  test('is empty when no module fills the zone', () => {
    expect(getPremiumViewSlots('execution-history', 'row-tags')).toEqual([])
  })

  test('returns the visible slots of the zone, from every enabled module, sorted', () => {
    const a: PremiumModule = {
      id: 'a',
      viewSlots: [
        { view: 'execution-history', zone: 'row-tags', component: Second, order: 20 },
        { view: 'execution-history', zone: 'detail-tags', component: First },
        { view: 'execution-history', zone: 'row-tags', component: Hidden, isVisible: () => false },
      ],
    }
    const b: PremiumModule = {
      id: 'b',
      viewSlots: [{ view: 'execution-history', zone: 'row-tags', component: First, order: 10 }],
    }
    const disabled: PremiumModule = {
      id: 'disabled',
      isEnabled: () => false,
      viewSlots: [{ view: 'execution-history', zone: 'row-tags', component: Hidden }],
    }
    registerPremiumModules([a, b, disabled])

    expect(
      getPremiumViewSlots('execution-history', 'row-tags').map((slot) => slot.component),
    ).toEqual([First, Second])
    expect(getPremiumViewSlots('section-view', 'row-tags')).toEqual([])
  })
})
