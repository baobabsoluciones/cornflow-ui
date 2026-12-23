<!--
  CoreChartLegend: what each colour of a chart stands for, with an optional figure beside it.
  - `items`: `key`, `label`, `color`, an optional `value` already formatted ("1,240 · 32%") and
    `dashed` for a series drawn as a dashed line (a comparison).
  - `toggleable`: each entry is a button that hides or shows its series; `v-model:hidden` holds the
    keys hidden. The last visible entry cannot be hidden, so the chart is never empty.
  - `layout`: `row` (above or under a chart) or `column` (beside a donut).
  <CoreChartLegend v-model:hidden="hidden" toggleable :items="[
    { key: 'a', label: 'Line A', color: '#326786' },
    { key: 'plan', label: 'Published plan', color: '#6e6e6e', dashed: true },
  ]" />
-->
<template>
  <ul
    class="core-chart-legend"
    :class="`core-chart-legend--${layout}`"
  >
    <li
      v-for="item in items"
      :key="item.key"
      class="core-chart-legend__item"
    >
      <component
        :is="toggleable ? 'button' : 'span'"
        class="core-chart-legend__entry"
        :class="{ 'is-hidden': isHidden(item.key) }"
        :type="toggleable ? 'button' : undefined"
        :aria-pressed="toggleable ? !isHidden(item.key) : undefined"
        :disabled="toggleable && isLastVisible(item.key) ? true : undefined"
        @click="toggleable && toggle(item.key)"
      >
        <span
          class="core-chart-legend__swatch"
          :class="{ 'core-chart-legend__swatch--dashed': item.dashed }"
          :style="{ '--swatch': item.color }"
          aria-hidden="true"
        />
        <span class="core-chart-legend__label">{{ item.label }}</span>
        <span
          v-if="item.value"
          class="core-chart-legend__value"
        >{{ item.value }}</span>
      </component>
    </li>
  </ul>
</template>

<script setup lang="ts">
defineOptions({ name: 'CoreChartLegend' })

/** An entry of the legend. */
export interface CoreChartLegendItem {
  key: string
  label: string
  color: string
  value?: string
  dashed?: boolean
}

const props = withDefaults(
  defineProps<{
    items: CoreChartLegendItem[]
    toggleable?: boolean
    hidden?: string[]
    layout?: 'row' | 'column'
  }>(),
  { toggleable: false, hidden: () => [], layout: 'row' },
)

const emit = defineEmits<{ 'update:hidden': [keys: string[]] }>()

const isHidden = (key: string) => props.hidden.includes(key)

const isLastVisible = (key: string) =>
  !isHidden(key) && props.items.filter((item) => !isHidden(item.key)).length === 1

function toggle(key: string) {
  if (isLastVisible(key)) return
  emit(
    'update:hidden',
    isHidden(key) ? props.hidden.filter((hidden) => hidden !== key) : [...props.hidden, key],
  )
}
</script>

<style scoped>
.core-chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 1) calc(var(--spacing) * 4);
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-text);
}

.core-chart-legend--column {
  flex-direction: column;
  flex-wrap: nowrap;
  gap: calc(var(--spacing) * 2);
}

.core-chart-legend__entry {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  width: 100%;
  margin: 0;
  padding: 2px 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
}

button.core-chart-legend__entry {
  cursor: pointer;
  border-radius: var(--radius-sm);
}

button.core-chart-legend__entry:hover:not(:disabled) .core-chart-legend__label {
  text-decoration: underline;
}

button.core-chart-legend__entry:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

button.core-chart-legend__entry:disabled {
  cursor: default;
}

.core-chart-legend__swatch {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: var(--radius-full);
  background: var(--swatch);
}

.core-chart-legend__swatch--dashed {
  width: 14px;
  height: 0;
  border-top: 2px dashed var(--swatch);
  border-radius: 0;
  background: none;
}

.core-chart-legend__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.core-chart-legend__value {
  margin-left: auto;
  padding-left: calc(var(--spacing) * 3);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.core-chart-legend__entry.is-hidden {
  color: var(--color-text-subtle);
}

.core-chart-legend__entry.is-hidden .core-chart-legend__swatch {
  opacity: 0.3;
}

.core-chart-legend__entry.is-hidden .core-chart-legend__label {
  text-decoration: line-through;
}
</style>
