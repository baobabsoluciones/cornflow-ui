<!--
  CoreFilterBar: the filters of a dashboard in one line, declared as data (see `filterModel`).
  - `fields`: each filter, by `type`:
    - `select`: a chip with the options and "All" (`null`); `searchable` adds a search box.
    - `multi`: a chip where several options are ticked; none ticked is all (`[]`).
    - `dateRange`: a chip with the first and last day (`{ from, to }`, `YYYY-MM-DD`), its `min` and
      `max`, and ready-made `presets`.
    - `segmented`: joined buttons where one is always picked (a view: units or hours).
    - `search`: a search box; the value changes once the user stops typing.
  - `v-model`: the values by filter key. `useDashboardFilters` keeps them, with their defaults,
    and can filter rows and keep them in the URL.
  - `defaults`: what "Reset" goes back to (the empty value of each filter otherwise); "Reset" shows
    while a filter differs from it, and emits `reset` too.
  - `title`: a label before the filters. `sticky` keeps the bar at the top while the page scrolls.
  - `actions` slot: buttons at the end of the line (export, refresh).
  <CoreFilterBar v-model="filters" :fields="[
    { key: 'line', label: 'Line', type: 'select', options: lines },
    { key: 'products', label: 'Products', type: 'multi', options: products },
    { key: 'horizon', label: 'Horizon', type: 'dateRange', min: '2026-01-05' },
    { key: 'unit', label: 'Show', type: 'segmented', options: [{ value: 'u', label: 'Units' }, { value: 'h', label: 'Hours' }] },
  ]" />
-->
<template>
  <div
    class="core-filter-bar"
    :class="{ 'core-filter-bar--sticky': sticky }"
    role="group"
    :aria-label="title || t('dashboard.filters.title')"
  >
    <span
      v-if="title"
      class="core-filter-bar__title"
    >
      <CoreIcon
        name="mdi-filter-variant"
        :size="16"
      />
      {{ title }}
    </span>

    <template
      v-for="field in fields"
      :key="field.key"
    >
      <FilterChip
        v-if="field.type === 'select'"
        :label="field.label"
        :icon="field.icon"
        :value="modelValue[field.key] ?? null"
        :options="field.options"
        :all-label="t('dashboard.filters.all')"
        :show-counts="field.options.some((option) => option.count !== undefined)"
        :searchable="field.searchable"
        :search-placeholder="t('dashboard.filters.search')"
        :empty-text="t('dashboard.filters.noMatches')"
        :data-testid="`filter-${field.key}`"
        @pick="update(field.key, $event)"
      />

      <FilterChip
        v-else-if="field.type === 'multi'"
        :label="field.label"
        :icon="field.icon"
        :value="picked(field).length ? picked(field) : null"
        :value-text="multiText(field)"
        :options="field.options"
        :all-label="t('dashboard.filters.all')"
        :menu-width="280"
        :data-testid="`filter-${field.key}`"
      >
        <template #panel>
          <div class="core-filter-bar__panel">
            <CoreTextField
              v-if="field.options.length >= SEARCH_FROM"
              v-model="queries[field.key]"
              size="small"
              :placeholder="t('dashboard.filters.search')"
              :aria-label="t('dashboard.filters.search')"
            />
            <ul class="core-filter-bar__options">
              <li
                v-for="option in shownOptions(field)"
                :key="String(option.value)"
              >
                <CoreCheckbox
                  :model-value="isPicked(field, option.value)"
                  :label="option.title"
                  @update:model-value="toggle(field, option.value, $event)"
                />
                <span
                  v-if="option.count !== undefined"
                  class="core-filter-bar__count"
                >{{ option.count }}</span>
              </li>
              <li
                v-if="!shownOptions(field).length"
                class="core-filter-bar__empty"
              >
                {{ t('dashboard.filters.noMatches') }}
              </li>
            </ul>
            <div class="core-filter-bar__panel-footer">
              <CoreButton
                variant="text"
                size="small"
                :text="t('common.clear')"
                :disabled="!picked(field).length"
                @click="update(field.key, [])"
              />
            </div>
          </div>
        </template>
      </FilterChip>

      <FilterChip
        v-else-if="field.type === 'dateRange'"
        :label="field.label"
        :icon="field.icon ?? 'mdi-calendar-blank-outline'"
        :value="hasRange(field) ? range(field) : null"
        :value-text="rangeText(field)"
        :options="[]"
        :all-label="t('dashboard.filters.all')"
        :menu-width="300"
        :data-testid="`filter-${field.key}`"
      >
        <template #panel>
          <div class="core-filter-bar__panel">
            <div
              v-if="field.presets?.length"
              class="core-filter-bar__presets"
            >
              <button
                v-for="preset in field.presets"
                :key="preset.key"
                type="button"
                class="core-filter-bar__preset"
                :class="{ 'is-picked': isPreset(field, preset) }"
                :aria-pressed="isPreset(field, preset)"
                @click="update(field.key, { from: preset.from, to: preset.to })"
              >
                {{ preset.label }}
              </button>
            </div>
            <div class="core-filter-bar__range">
              <label class="core-filter-bar__field">
                <span class="core-filter-bar__field-label">{{ t('common.from') }}</span>
                <CoreTextField
                  type="date"
                  size="small"
                  :model-value="range(field).from"
                  :min="field.min"
                  :max="range(field).to ?? field.max"
                  :data-testid="`filter-${field.key}-from`"
                  @update:model-value="setRangeEnd(field, 'from', $event)"
                />
              </label>
              <label class="core-filter-bar__field">
                <span class="core-filter-bar__field-label">{{ t('common.to') }}</span>
                <CoreTextField
                  type="date"
                  size="small"
                  :model-value="range(field).to"
                  :min="range(field).from ?? field.min"
                  :max="field.max"
                  :data-testid="`filter-${field.key}-to`"
                  @update:model-value="setRangeEnd(field, 'to', $event)"
                />
              </label>
            </div>
            <div class="core-filter-bar__panel-footer">
              <CoreButton
                variant="text"
                size="small"
                :text="t('common.clear')"
                :disabled="!hasRange(field)"
                @click="update(field.key, { from: null, to: null })"
              />
            </div>
          </div>
        </template>
      </FilterChip>

      <div
        v-else-if="field.type === 'segmented'"
        class="core-filter-bar__segmented"
        :data-testid="`filter-${field.key}`"
      >
        <span class="core-filter-bar__segmented-label">{{ field.label }}</span>
        <CoreSegmentedControl
          :model-value="modelValue[field.key]"
          :options="field.options"
          variant="soft"
          size="small"
          :aria-label="field.label"
          @update:model-value="update(field.key, $event)"
        />
      </div>

      <CoreSearchInput
        v-else-if="field.type === 'search'"
        v-model="queries[field.key]"
        class="core-filter-bar__search"
        :placeholder="field.placeholder || field.label"
        :aria-label="field.label"
        :show-shortcut="false"
        :data-testid="`filter-${field.key}`"
        @search="update(field.key, $event)"
        @clear="update(field.key, '')"
      />
    </template>

    <div class="core-filter-bar__end">
      <slot name="actions" />
      <CoreButton
        v-if="activeCount > 0"
        variant="text"
        size="small"
        icon="mdi-restore"
        :text="t('dashboard.filters.reset', { count: activeCount })"
        data-testid="filter-reset"
        @click="reset"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreCheckbox from '@cornflow-ui/core/components/core/CoreCheckbox.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreSegmentedControl from '@cornflow-ui/core/components/core/CoreSegmentedControl.vue'
import CoreTextField from '@cornflow-ui/core/components/core/CoreTextField.vue'
import FilterChip from '@cornflow-ui/core/components/core/filters/FilterChip.vue'
import CoreSearchInput from '@cornflow-ui/core/components/core/table/CoreSearchInput.vue'
import {
  initialFilters,
  sameFilter,
  sameFilterValue,
  type CoreDatePreset,
  type CoreDateRange,
  type CoreDateRangeFilter,
  type CoreFilterField,
  type CoreFilterValues,
  type CoreMultiFilter,
} from '@cornflow-ui/core/components/core/dashboard/filterModel'
import { currentLocale, i18n } from '@cornflow-ui/core/plugins/i18n'

defineOptions({ name: 'CoreFilterBar' })

const props = withDefaults(
  defineProps<{
    fields: CoreFilterField[]
    modelValue: CoreFilterValues
    defaults?: CoreFilterValues
    title?: string
    sticky?: boolean
  }>(),
  { defaults: () => ({}), title: '', sticky: false },
)

const emit = defineEmits<{
  'update:modelValue': [values: CoreFilterValues]
  reset: []
}>()

const t = (key: string, values?: Record<string, unknown>) =>
  values ? i18n.global.t(key, values) : i18n.global.t(key)

/** The search box of a list of ticks shows up from this many options. */
const SEARCH_FROM = 8

const base = computed(() => initialFilters(props.fields, props.defaults))

const activeCount = computed(
  () =>
    props.fields.filter((field) => !sameFilter(field, props.modelValue[field.key], base.value[field.key]))
      .length,
)

function update(key: string, value: unknown) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

function reset() {
  emit('update:modelValue', { ...base.value })
  emit('reset')
}

/** Text typed in each search box: the lists of ticks, and the search filters. */
const queries = reactive<Record<string, string>>({})

// A search filter's box shows its value when it changes from outside (a reset, the URL).
watch(
  () => props.fields.filter((field) => field.type === 'search').map((field) => props.modelValue[field.key]),
  () => {
    for (const field of props.fields) {
      if (field.type === 'search') queries[field.key] = String(props.modelValue[field.key] ?? '')
    }
  },
  { immediate: true },
)

const picked = (field: CoreMultiFilter): unknown[] =>
  (props.modelValue[field.key] as unknown[] | null) ?? []

const isPicked = (field: CoreMultiFilter, value: unknown) =>
  picked(field).some((pick) => sameFilterValue(pick, value))

function toggle(field: CoreMultiFilter, value: unknown, on: boolean) {
  const rest = picked(field).filter((pick) => !sameFilterValue(pick, value))
  // In the order of the options, so the value does not depend on the order of the clicks.
  const next = on ? field.options.map((option) => option.value).filter((option) =>
    [...rest, value].some((pick) => sameFilterValue(pick, option)),
  ) : rest
  update(field.key, next)
}

function shownOptions(field: CoreMultiFilter) {
  const text = (queries[field.key] ?? '').trim().toLocaleLowerCase()
  if (!text) return field.options
  return field.options.filter((option) => option.title.toLocaleLowerCase().includes(text))
}

function multiText(field: CoreMultiFilter): string | undefined {
  const titles = field.options
    .filter((option) => isPicked(field, option.value))
    .map((option) => option.title)
  if (!titles.length) return undefined
  return titles.length === 1 ? titles[0] : `${titles[0]} +${titles.length - 1}`
}

const range = (field: CoreDateRangeFilter): CoreDateRange => {
  const value = (props.modelValue[field.key] ?? {}) as Partial<CoreDateRange>
  return { from: value.from ?? null, to: value.to ?? null }
}

const hasRange = (field: CoreDateRangeFilter) => Boolean(range(field).from || range(field).to)

const isPreset = (field: CoreDateRangeFilter, preset: CoreDatePreset) =>
  range(field).from === preset.from && range(field).to === preset.to

function setRangeEnd(field: CoreDateRangeFilter, end: 'from' | 'to', value: unknown) {
  update(field.key, { ...range(field), [end]: value ? String(value) : null })
}

function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00`)
  if (Number.isNaN(date.getTime())) return day
  return new Intl.DateTimeFormat(currentLocale.value, { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function rangeText(field: CoreDateRangeFilter): string | undefined {
  const { from, to } = range(field)
  if (!from && !to) return undefined
  const preset = field.presets?.find((item) => isPreset(field, item))
  if (preset) return preset.label
  if (from && to) return `${formatDay(from)} – ${formatDay(to)}`
  if (from) return t('dashboard.filters.fromDay', { day: formatDay(from) })
  return t('dashboard.filters.toDay', { day: formatDay(to as string) })
}
</script>

<style scoped>
.core-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  min-width: 0;
  padding: calc(var(--spacing) * 2.5) calc(var(--spacing) * 4);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  font-family: var(--font-sans);
  font-size: var(--text-md);
  color: var(--color-text);
}

.core-filter-bar--sticky {
  position: sticky;
  top: 0;
  z-index: 3;
  box-shadow: var(--shadow-sm);
}

.core-filter-bar__title {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  margin-right: calc(var(--spacing) * 2);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.core-filter-bar__segmented {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
}

.core-filter-bar__segmented-label {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.core-filter-bar__search {
  flex: 0 1 220px;
}

.core-filter-bar__end {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  margin-left: auto;
}

.core-filter-bar__panel {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  padding: calc(var(--spacing) * 2);
}

.core-filter-bar__options {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 260px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.core-filter-bar__options li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--spacing) * 2);
  padding: 2px calc(var(--spacing) * 1);
  border-radius: var(--radius-sm);
}

.core-filter-bar__options li:hover {
  background: var(--color-surface-hover);
}

.core-filter-bar__count {
  font-size: var(--text-sm);
  color: var(--color-text-subtle);
  font-variant-numeric: tabular-nums;
}

.core-filter-bar__options .core-filter-bar__empty {
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 1);
  color: var(--color-text-muted);
}

.core-filter-bar__options .core-filter-bar__empty:hover {
  background: none;
}

.core-filter-bar__presets {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 1.5);
}

.core-filter-bar__preset {
  padding: 2px calc(var(--spacing) * 2.5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  font: inherit;
  font-size: var(--text-sm);
  color: var(--color-text);
  cursor: pointer;
}

.core-filter-bar__preset:hover {
  background: var(--color-surface-hover);
}

.core-filter-bar__preset.is-picked {
  border-color: var(--color-primary-soft);
  background: var(--color-primary-subtle);
  color: var(--color-primary);
}

.core-filter-bar__preset:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.core-filter-bar__range {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: calc(var(--spacing) * 2);
}

.core-filter-bar__field {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);
  min-width: 0;
}

.core-filter-bar__field-label {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.core-filter-bar__panel-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: calc(var(--spacing) * 1);
  border-top: 1px solid var(--color-divider);
}
</style>
