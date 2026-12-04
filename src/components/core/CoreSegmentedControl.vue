<!--
  CoreSegmentedControl: a row of joined buttons where one is picked, for switching between views
  or modes ("Summary | Side by side | Changes", "Excel | Database").

  - `v-model`: the value of the picked option.
  - Each option has a `label`, and optionally a `count` (shown after it), an `icon`, a `title`
    (tooltip) and `disabled`.
  - `variant`: `solid` (the picked one filled in the primary) or `soft` (a white pill on a grey
    track, for groups of tabs). In `soft`, the pill slides to the option picked.

  <CoreSegmentedControl v-model="view" :options="[{ value: 'summary', label: 'Summary' }]" />
-->
<template>
  <div
    ref="root"
    class="core-segmented"
    :class="[`core-segmented--${variant}`, `core-segmented--${size}`, { 'has-pill': pill }]"
    role="radiogroup"
    @keydown="onRadioGroupKey($event, enabledValues, modelValue, (value) => emit('update:modelValue', value))"
  >
    <span
      v-if="pill"
      class="core-segmented__pill"
      :class="{ 'is-placed': pillPlaced }"
      :style="{
        transform: `translate(${pill.x}px, ${pill.y}px)`,
        width: `${pill.width}px`,
        height: `${pill.height}px`,
      }"
      aria-hidden="true"
      data-testid="core-segmented-pill"
    />
    <button
      v-for="option in options"
      :key="String(option.value)"
      type="button"
      role="radio"
      class="core-segmented__option"
      :class="{ 'is-on': option.value === modelValue }"
      :aria-checked="option.value === modelValue"
      :tabindex="radioTabIndex(enabledValues, modelValue, option.value)"
      :disabled="option.disabled"
      :title="option.title"
      :data-value="String(option.value)"
      @click="emit('update:modelValue', option.value)"
    >
      <CoreIcon v-if="option.icon" :name="option.icon" :size="15" />
      <span>{{ option.label }}</span>
      <span v-if="option.count !== undefined" class="core-segmented__count">{{
        option.count
      }}</span>
      <slot name="after" :option="option" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import { onRadioGroupKey, radioTabIndex } from '@cornflow-ui/core/utils/radioGroup'

defineOptions({ name: 'CoreSegmentedControl' })

export interface CoreSegmentedOption {
  value: unknown
  label: string
  count?: number | string
  icon?: string
  title?: string
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue?: unknown
    options: CoreSegmentedOption[]
    variant?: 'solid' | 'soft'
    size?: 'small' | 'default'
  }>(),
  { modelValue: undefined, variant: 'solid', size: 'default' },
)

const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>()

/** The options the arrows go through: the ones not disabled. */
const enabledValues = computed(() => props.options.filter((option) => !option.disabled).map((option) => option.value))

// ── Sliding pill (soft) ─────────────────────────────────────────────────────
// The pill is drawn once under the buttons and moved to the picked one, so changing the option
// slides it there. Until the picked button can be measured (not rendered yet, hidden, or in a
// test without layout), the picked button paints its own pill.

const root = ref<HTMLElement | null>(null)
/** Where the picked button is, inside the control; null without a pill. */
const pill = ref<{ x: number; y: number; width: number; height: number } | null>(null)
/** Off for the first placement, so the pill shows in place instead of sliding in. */
const pillPlaced = ref(false)

function placePill() {
  const picked =
    props.variant === 'soft' ? root.value?.querySelector<HTMLElement>('.core-segmented__option.is-on') : null
  if (!picked?.offsetWidth) {
    pill.value = null
    pillPlaced.value = false
    return
  }
  pill.value = {
    x: picked.offsetLeft,
    y: picked.offsetTop,
    width: picked.offsetWidth,
    height: picked.offsetHeight,
  }
  if (!pillPlaced.value) requestAnimationFrame(() => (pillPlaced.value = pill.value !== null))
}

watch(
  () => [props.modelValue, props.options, props.variant, props.size],
  () => nextTick(placePill),
  { deep: true },
)

// The buttons change width with the language, the font loading and the room the control has.
let resizeObserver: ResizeObserver | undefined

onMounted(() => {
  placePill()
  if (typeof ResizeObserver === 'function' && root.value) {
    resizeObserver = new ResizeObserver(() => placePill())
    resizeObserver.observe(root.value)
  }
})

onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<style scoped>
.core-segmented {
  display: inline-flex;
  flex: none;
  font-family: var(--font-sans);
}

.core-segmented__option {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  border: 0;
  background: transparent;
  font: inherit;
  font-size: var(--text-md);
  color: var(--color-text-muted);
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-standard),
    color var(--duration-fast) var(--ease-standard);
}

.core-segmented__option:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.core-segmented__count {
  font-size: var(--text-sm);
  color: var(--color-text-subtle);
}

/* Solid: joined buttons with a border; the picked one filled. */
.core-segmented--solid {
  overflow: hidden;
  border: 1px solid var(--color-border-input);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.core-segmented--solid .core-segmented__option {
  height: 30px;
  padding: 0 calc(var(--spacing) * 3);
}

.core-segmented--solid .core-segmented__option + .core-segmented__option {
  border-left: 1px solid var(--color-border-input);
}

.core-segmented--solid .core-segmented__option:not(.is-on):hover {
  background: var(--color-surface-hover);
}

.core-segmented--solid .core-segmented__option.is-on {
  background: var(--color-primary);
  color: var(--color-on-primary);
}

.core-segmented--solid .core-segmented__option.is-on .core-segmented__count {
  color: inherit;
  opacity: 0.8;
}

/* Soft: a grey track with the picked one as a raised white pill. */
.core-segmented--soft {
  position: relative;
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-lg);
  background: var(--color-surface-muted);
}

.core-segmented--soft .core-segmented__option {
  height: 30px;
  padding: 0 calc(var(--spacing) * 3);
  border-radius: var(--radius-md);
}

.core-segmented--soft .core-segmented__option:not(.is-on):hover {
  color: var(--color-text);
}

.core-segmented--soft .core-segmented__option.is-on {
  background: var(--color-surface);
  color: var(--color-primary);
  font-weight: var(--font-weight-medium);
  box-shadow: var(--shadow-sm);
}

/* With the sliding pill, the pill paints the picked one and the buttons sit on top of it. */
.core-segmented__pill {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  pointer-events: none;
}

.core-segmented__pill.is-placed {
  transition:
    transform var(--duration-base) var(--ease-standard),
    width var(--duration-base) var(--ease-standard),
    height var(--duration-base) var(--ease-standard);
}

.core-segmented--soft.has-pill .core-segmented__option {
  position: relative;
}

.core-segmented--soft.has-pill .core-segmented__option.is-on {
  background: transparent;
  box-shadow: none;
}

@media (prefers-reduced-motion: reduce) {
  .core-segmented__pill.is-placed {
    transition: none;
  }
}

.core-segmented--small .core-segmented__option {
  height: 26px;
  padding: 0 calc(var(--spacing) * 2.5);
  font-size: var(--text-sm);
}
</style>
