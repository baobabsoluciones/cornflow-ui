<!--
  ReviewTableList: the tables of the data to pick one, in their groups, with a search.

  - "Overview" first, then every table with how many rows (or settings) it has. A table with
    changes not applied yet says so with an icon and a text, and so does one where the data checks
    found something (how many rows, as an error or as worth a look).
  - The names of the groups show when there is more than one group.
  - The search narrows the list by name; when nothing matches, it says so.
  - `collapsed` (a narrow place) folds the list under a button that names the table on screen.

  <ReviewTableList v-model="tableKey" :groups="groups" />
-->
<template>
  <nav class="review-tables" :class="{ 'is-collapsed': collapsed }" :aria-label="$t('createExecution.review.tablesLabel')" data-testid="review-tables-list">
    <button
      v-if="collapsed"
      type="button"
      class="review-tables__toggle"
      :aria-expanded="open"
      :aria-controls="panelId"
      data-testid="review-tables-toggle"
      @click="open = !open"
    >
      <CoreIcon name="mdi-table-multiple" :size="18" />
      <span class="review-tables__toggle-text">
        <span class="review-tables__toggle-caption">{{ $t('createExecution.review.tables') }}</span>
        <span class="review-tables__toggle-current">{{ currentLabel }}</span>
      </span>
      <CoreIcon :name="open ? 'mdi-chevron-up' : 'mdi-chevron-down'" :size="18" />
    </button>

    <div v-show="!collapsed || open" :id="panelId" class="review-tables__panel">
      <CoreSearchInput
        v-model="query"
        block
        clearable
        class="review-tables__search"
        :placeholder="$t('createExecution.review.search')"
        data-testid="review-tables-search"
      />

      <button
        v-if="!needle"
        type="button"
        class="review-tables__item"
        :class="{ 'is-current': modelValue === null }"
        :aria-current="modelValue === null ? 'true' : undefined"
        data-testid="review-tables-overview"
        @click="pick(null)"
      >
        <CoreIcon name="mdi-view-dashboard-outline" :size="16" class="review-tables__icon" />
        <span class="review-tables__name">{{ $t('createExecution.review.overview') }}</span>
      </button>

      <section v-for="group in shownGroups" :key="group.name" class="review-tables__group" data-testid="review-tables-group">
        <h3 v-if="showHeadings" class="review-tables__heading">
          {{ group.name || $t('createExecution.review.otherGroup') }}
        </h3>
        <ul class="review-tables__items">
          <li v-for="table in group.tables" :key="table.key">
            <button
              type="button"
              class="review-tables__item"
              :class="{ 'is-current': modelValue === table.key }"
              :aria-current="modelValue === table.key ? 'true' : undefined"
              :data-testid="`review-table-${table.key}`"
              @click="pick(table.key)"
            >
              <CoreIcon :name="ICONS[table.view]" :size="16" class="review-tables__icon" />
              <span class="review-tables__name">{{ table.label }}</span>
              <span
                v-if="table.finding"
                class="review-tables__finding"
                :class="`is-${table.finding.kind}`"
                :title="findingText(table)"
                :data-testid="`review-table-${table.key}-finding`"
              >
                <CoreIcon :name="table.finding.kind === 'error' ? 'mdi-alert-circle' : 'mdi-alert'" :size="14" />
                <span aria-hidden="true">{{ formatCount(table.finding.count) }}</span>
                <span class="review-tables__sr">{{ findingText(table) }}</span>
              </span>
              <span v-if="table.pending > 0" class="review-tables__pending" :title="pendingText(table.pending)">
                <CoreIcon name="mdi-pencil" :size="12" />
                <span class="review-tables__sr">{{ pendingText(table.pending) }}</span>
              </span>
              <span class="review-tables__count" :title="sizeText(table)">
                <span aria-hidden="true">{{ formatCount(table.rows) }}</span>
                <span class="review-tables__sr">{{ sizeText(table) }}</span>
              </span>
            </button>
          </li>
        </ul>
      </section>

      <p v-if="needle && shownGroups.length === 0" class="review-tables__none" role="status" data-testid="review-tables-none">
        {{ $t('createExecution.review.noMatch', { query: query.trim() }) }}
      </p>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreSearchInput from '@cornflow-ui/core/components/core/table/CoreSearchInput.vue'
import type {
  ReviewTable,
  ReviewTableGroup,
} from '@cornflow-ui/core/composables/create-execution/reviewTables'
import type { ShownView } from '@cornflow-ui/core/utils/tablePresentation'

defineOptions({ name: 'ReviewTableList' })

const props = withDefaults(
  defineProps<{
    /** The table on screen, or null for the overview. */
    modelValue: string | null
    groups: ReviewTableGroup[]
    collapsed?: boolean
  }>(),
  { collapsed: false },
)

const emit = defineEmits<{ 'update:modelValue': [key: string | null] }>()

const { t, locale } = useI18n()

const ICONS: Record<ShownView, string> = {
  settings: 'mdi-tune-variant',
  compact: 'mdi-tune-variant',
  heatmap: 'mdi-grid',
  table: 'mdi-table',
}

const panelId = useId()
const query = ref('')
const open = ref(false)

/** Lower case and without accents, so "demanda" finds "Demanda" and "codigo", "Código". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const needle = computed(() => fold(query.value.trim()))

const shownGroups = computed<ReviewTableGroup[]>(() => {
  if (!needle.value) return props.groups
  return props.groups
    .map((group) => ({
      ...group,
      tables: group.tables.filter((table) => fold(table.label).includes(needle.value)),
    }))
    .filter((group) => group.tables.length > 0)
})

const showHeadings = computed(() => props.groups.length > 1)

const currentLabel = computed(() => {
  if (props.modelValue === null) return t('createExecution.review.overview')
  for (const group of props.groups) {
    const table = group.tables.find((item) => item.key === props.modelValue)
    if (table) return table.label
  }
  return ''
})

const formatCount = (count: number) => new Intl.NumberFormat(locale.value).format(count)

const sizeText = (table: ReviewTable) =>
  t(
    table.isObject ? 'createExecution.review.settingsCount' : 'createExecution.review.rowsCount',
    { n: formatCount(table.rows) },
    table.rows,
  )

const findingText = (table: ReviewTable) =>
  table.finding
    ? t(
        table.finding.kind === 'error'
          ? 'createExecution.findings.tableErrors'
          : 'createExecution.findings.tableWarnings',
        { count: formatCount(table.finding.count) },
        table.finding.count,
      )
    : ''

const pendingText = (count: number) => t('createExecution.review.pending', { n: count }, count)

function pick(key: string | null) {
  open.value = false
  emit('update:modelValue', key)
}
</script>

<style scoped>
.review-tables {
  display: flex;
  flex-direction: column;
  min-height: 0;
  font-family: var(--font-sans);
  color: var(--color-text);
}

.review-tables__panel {
  /* What is said only to screen readers inside scrolls here, not in the page around */
  position: relative;
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);
  min-height: 0;
  overflow: auto;
  padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2) calc(var(--spacing) * 3);
}

.review-tables__search {
  flex: none;
  margin-bottom: calc(var(--spacing) * 1.5);
}

.review-tables__group {
  display: flex;
  flex-direction: column;
}

.review-tables__heading {
  margin: calc(var(--spacing) * 3) 0 calc(var(--spacing) * 1);
  padding: 0 calc(var(--spacing) * 2.5);
  font-size: var(--text-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.review-tables__items {
  margin: 0;
  padding: 0;
  list-style: none;
}

.review-tables__item {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  width: 100%;
  min-height: 32px;
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2.5);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  font: inherit;
  font-size: var(--text-md);
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.review-tables__item:hover {
  background: var(--color-surface-hover);
}

.review-tables__item:focus-visible,
.review-tables__toggle:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.review-tables__item.is-current {
  background: var(--color-primary-subtle);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
}

.review-tables__icon {
  flex: none;
  color: var(--color-text-subtle);
}

.review-tables__item.is-current .review-tables__icon {
  color: inherit;
}

.review-tables__name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.review-tables__pending {
  flex: none;
  display: inline-flex;
  color: var(--color-info-strong);
}

.review-tables__count {
  flex: none;
  font-size: var(--text-sm);
  font-weight: var(--font-weight-regular);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}

.review-tables__none {
  margin: calc(var(--spacing) * 2) 0 0;
  padding: 0 calc(var(--spacing) * 2.5);
  font-size: var(--text-md);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.review-tables__toggle {
  flex: none;
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2.5);
  margin: 0 calc(var(--spacing) * 2) calc(var(--spacing) * 1);
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font: inherit;
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.review-tables__toggle-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 calc(var(--spacing) * 2);
}

.review-tables__toggle-caption {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.review-tables__toggle-current {
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
}

/* Folded: the list opens under its button and takes at most part of the height. */
.review-tables.is-collapsed .review-tables__panel {
  max-height: 320px;
  margin: 0 calc(var(--spacing) * 2) calc(var(--spacing) * 2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding-top: calc(var(--spacing) * 2);
}

.review-tables__finding {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
}

.review-tables__finding.is-error {
  color: var(--color-danger-strong);
}

.review-tables__finding.is-warning {
  color: var(--color-warning-strong);
}

.review-tables__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
