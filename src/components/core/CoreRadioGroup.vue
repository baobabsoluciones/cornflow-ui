<!--
  CoreRadioGroup: a list of options where one is picked, each with a line that explains it ("What
  to do with the changes": save only / recalculate / run again).

  - `v-model`: the value of the picked option.
  - Each option has a `label`, and optionally a `description` (under it), an `icon` and `disabled`.
  - `label`: the question the group answers, for assistive technology.
  - `disabled`: the whole group, e.g. while what was picked is being saved.

  <CoreRadioGroup v-model="action" label="What to do with the changes" :options="[
    { value: 'none', label: 'Only save' },
    { value: 'rerun', label: 'Run the model again', description: 'Takes longer' },
  ]" />
-->
<template>
  <div
    class="core-radio-group"
    role="radiogroup"
    :aria-label="label || undefined"
    :aria-disabled="disabled || undefined"
    @keydown="!disabled && onRadioGroupKey($event, enabledValues, modelValue, pick)"
  >
    <button
      v-for="option in options"
      :key="String(option.value)"
      type="button"
      role="radio"
      class="core-radio-group__option"
      :class="{ 'is-on': option.value === modelValue }"
      :aria-checked="option.value === modelValue"
      :tabindex="radioTabIndex(enabledValues, modelValue, option.value)"
      :disabled="disabled || option.disabled"
      :data-value="String(option.value)"
      @click="pick(option.value)"
    >
      <CoreIcon
        :name="option.value === modelValue ? 'mdi-radiobox-marked' : 'mdi-radiobox-blank'"
        :size="18"
        class="core-radio-group__radio"
      />
      <span class="core-radio-group__body">
        <span class="core-radio-group__head">
          <CoreIcon v-if="option.icon" :name="option.icon" :size="16" class="core-radio-group__icon" />
          <span class="core-radio-group__label">{{ option.label }}</span>
        </span>
        <span v-if="option.description" class="core-radio-group__description">{{
          option.description
        }}</span>
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import { onRadioGroupKey, radioTabIndex } from '@cornflow-ui/core/utils/radioGroup'

defineOptions({ name: 'CoreRadioGroup' })

export interface CoreRadioOption {
  value: unknown
  label: string
  description?: string
  icon?: string
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue?: unknown
    options: CoreRadioOption[]
    label?: string
    disabled?: boolean
  }>(),
  { modelValue: undefined, label: '', disabled: false },
)

const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>()

/** The options the arrows go through: the ones not disabled. */
const enabledValues = computed(() =>
  props.options.filter((option) => !option.disabled).map((option) => option.value),
)

function pick(value: unknown) {
  if (props.disabled) return
  emit('update:modelValue', value)
}
</script>

<style scoped>
.core-radio-group {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  font-family: var(--font-sans);
}

.core-radio-group__option {
  display: flex;
  align-items: flex-start;
  gap: calc(var(--spacing) * 2);
  padding: calc(var(--spacing) * 2.5) calc(var(--spacing) * 3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--duration-fast) var(--ease-standard),
    background-color var(--duration-fast) var(--ease-standard);
}

.core-radio-group__option:hover:not(:disabled) {
  border-color: var(--color-border-strong);
}

.core-radio-group__option.is-on {
  border-color: var(--color-primary);
  background: var(--color-primary-subtle);
}

.core-radio-group__option:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.core-radio-group__option:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.core-radio-group__radio {
  flex: none;
  color: var(--color-text-subtle);
}

.core-radio-group__option.is-on .core-radio-group__radio {
  color: var(--color-primary);
}

.core-radio-group__body {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 0.5);
  min-width: 0;
}

.core-radio-group__head {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
}

.core-radio-group__icon {
  color: var(--color-text-muted);
}

.core-radio-group__label {
  font-size: var(--text-md);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.core-radio-group__description {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
