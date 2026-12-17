<!--
  CoreDatePicker: a field that opens a month calendar to pick a day, or a range of days.

  - `v-model`: the day as `YYYY-MM-DD` (or `null`); with `range`, `{ from, to }`. In a range the
    first click sets the start and the second the end (in either order); the panel closes then.
  - `presets`: shortcuts beside the calendar ("Last 7 days"), each a day or a range.
  - `min` / `max` and `disabled(day)`: days that cannot be picked.
  - `marks`: a tone by day, as dots in the calendar.
  - `clearable` shows a button that empties it; `placeholder`, the text when empty.
  - Sizes as the other fields: small (32px), default (36px), large (44px).

  <CoreDatePicker v-model="day" />
  <CoreDatePicker v-model="period" range :presets="[{ label: 'This week', value: { from, to } }]" />
-->
<template>
  <CorePopover
    v-model:open="open"
    align="start"
  >
    <template #trigger>
      <button
        type="button"
        :class="[
          'core-date-picker',
          'core-field',
          `core-date-picker--${size}`,
          { 'is-open': open, 'is-invalid': invalid, 'is-disabled': disabled, 'is-empty': !text },
        ]"
        :disabled="disabled"
        :aria-label="label || undefined"
        :aria-invalid="invalid || undefined"
      >
        <CoreIcon
          name="mdi-calendar-blank-outline"
          :size="16"
          class="core-date-picker__icon"
        />
        <span class="core-date-picker__text">{{ text || placeholderText }}</span>
        <span
          v-if="clearable && text && !disabled"
          class="core-date-picker__clear"
          role="button"
          tabindex="0"
          :aria-label="t('dashboard.calendar.clear')"
          @click.stop="clear"
          @keydown.enter.stop.prevent="clear"
          @keydown.space.stop.prevent="clear"
        >
          <CoreIcon
            name="mdi-close"
            :size="14"
          />
        </span>
      </button>
    </template>
    <div class="core-date-picker__panel">
      <ul
        v-if="presets.length"
        class="core-date-picker__presets"
      >
        <li
          v-for="preset in presets"
          :key="preset.label"
        >
          <button
            type="button"
            class="core-date-picker__preset"
            :class="{ 'is-active': samePreset(preset.value) }"
            @click="choose(preset.value)"
          >
            {{ preset.label }}
          </button>
        </li>
      </ul>
      <CoreCalendarMonth
        v-model:month="month"
        :selected="range ? null : single"
        :range="range ? shownRange : null"
        :min="min"
        :max="max"
        :disabled="disabledDay"
        :marks="marks"
        :week-starts-on="weekStartsOn"
        @pick="pick"
      />
    </div>
  </CorePopover>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CorePopover from '@cornflow-ui/core/components/core/CorePopover.vue'
import CoreCalendarMonth from '@cornflow-ui/core/components/core/dashboard/CoreCalendarMonth.vue'
import { dayKey, formatDay } from '@cornflow-ui/core/components/core/dashboard/timeModel'
import { i18n } from '@cornflow-ui/core/plugins/i18n'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreDatePicker' })

/** A range of days; either end may still be empty. */
export interface CoreDayRange {
  from: string | null
  to: string | null
}

export interface CoreDatePickerPreset {
  label: string
  value: string | CoreDayRange
}

const props = withDefaults(
  defineProps<{
    range?: boolean
    presets?: CoreDatePickerPreset[]
    min?: string
    max?: string
    disabled?: boolean
    disabledDay?: (day: string) => boolean
    marks?: Record<string, CoreTone>
    weekStartsOn?: number
    clearable?: boolean
    placeholder?: string
    label?: string
    invalid?: boolean
    size?: 'small' | 'default' | 'large'
  }>(),
  {
    range: false,
    presets: () => [],
    min: undefined,
    max: undefined,
    disabled: false,
    disabledDay: undefined,
    marks: () => ({}),
    weekStartsOn: 1,
    clearable: false,
    placeholder: undefined,
    label: undefined,
    invalid: false,
    size: 'default',
  },
)

const model = defineModel<string | CoreDayRange | null>({ default: null })

const t = (key: string) => i18n.global.t(key)

const open = ref(false)

const single = computed(() => (typeof model.value === 'string' ? model.value : null))

const value = computed<CoreDayRange>(() =>
  model.value && typeof model.value === 'object' ? model.value : { from: null, to: null },
)

/** The start picked while the end is still to come. */
const pending = ref<string | null>(null)

const shownRange = computed<CoreDayRange>(() =>
  pending.value ? { from: pending.value, to: pending.value } : value.value,
)

const anchor = () => (props.range ? value.value.from : single.value) ?? dayKey(new Date())

const month = ref(anchor().slice(0, 7))

watch(open, (isOpen) => {
  if (!isOpen) {
    pending.value = null
    return
  }
  month.value = anchor().slice(0, 7)
})

const placeholderText = computed(
  () => props.placeholder ?? t(props.range ? 'dashboard.calendar.pickRange' : 'dashboard.calendar.pickDay'),
)

const text = computed(() => {
  if (!props.range) return single.value ? formatDay(single.value) : ''
  const { from, to } = value.value
  if (!from && !to) return ''
  if (from && to && from === to) return formatDay(from)
  return `${from ? formatDay(from) : '…'} – ${to ? formatDay(to) : '…'}`
})

function pick(day: string) {
  if (!props.range) {
    model.value = day
    open.value = false
    return
  }
  if (!pending.value) {
    pending.value = day
    return
  }
  const [from, to] = pending.value <= day ? [pending.value, day] : [day, pending.value]
  pending.value = null
  model.value = { from, to }
  open.value = false
}

function choose(preset: string | CoreDayRange) {
  model.value = typeof preset === 'string' ? preset : { ...preset }
  open.value = false
}

const samePreset = (preset: string | CoreDayRange) =>
  typeof preset === 'string'
    ? preset === single.value
    : preset.from === value.value.from && preset.to === value.value.to

function clear() {
  model.value = props.range ? { from: null, to: null } : null
}
</script>

<style scoped>
.core-date-picker {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  min-width: 180px;
  margin: 0;
  padding: 0 calc(var(--spacing) * 1.5) 0 calc(var(--spacing) * 2.5);
  font-family: var(--font-sans);
  font-size: var(--text-md);
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.core-date-picker:focus-visible {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 12%, transparent);
}

.core-date-picker:disabled {
  cursor: default;
}

.core-date-picker--small {
  height: 32px;
}

.core-date-picker--default {
  height: 36px;
}

.core-date-picker--large {
  height: 44px;
  padding-left: calc(var(--spacing) * 3);
  font-size: var(--text-base);
}

.core-date-picker__icon {
  flex: none;
  color: var(--color-text-muted);
}

.core-date-picker__text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.core-date-picker.is-empty .core-date-picker__text {
  color: var(--color-text-subtle);
}

.core-date-picker__clear {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-full);
  color: var(--color-text-muted);
}

.core-date-picker__clear:hover,
.core-date-picker__clear:focus-visible {
  outline: none;
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.core-date-picker__panel {
  display: flex;
  gap: calc(var(--spacing) * 3);
  padding: calc(var(--spacing) * 1);
}

.core-date-picker__presets {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 130px;
  margin: 0;
  padding: 0 calc(var(--spacing) * 3) 0 0;
  border-right: 1px solid var(--color-border);
  list-style: none;
}

.core-date-picker__preset {
  width: 100%;
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  font: inherit;
  font-size: var(--text-sm);
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.core-date-picker__preset:hover {
  background: var(--color-surface-hover);
}

.core-date-picker__preset:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.core-date-picker__preset.is-active {
  background: var(--color-primary-subtle);
  color: var(--color-primary);
  font-weight: var(--font-weight-medium);
}
</style>
