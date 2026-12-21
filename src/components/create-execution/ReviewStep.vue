<!--
  ReviewStep: the second step of a new execution, where the data that was read is looked at and
  edited before launching.

  - On the left, the tables in their groups, with a search (`ReviewTableList`); in a narrow place
    the list folds above the data.
  - It opens on the overview: the tables and rows read, and the tables by group
    (`ReviewOverview`).
  - A table opens in the view that suits it: a settings list for a table of one record
    (`SettingsList`, as a compact table when it has many keys), a heatmap where the schema
    declares one (`TableHeatmap`), the table otherwise. Any of them can be seen as the table
    ("See it as a table") and back. Group and view come from the instance schema, or from
    `createExecution.tables` of the app's configuration (see `utils/tablePresentation.ts`).
  - Edits made in the settings list and in the table are the same pending changes: they are
    applied from the table, or when launching.
  - The header has the Excel menu (download the data, or overwrite it with a workbook), "Load
    filters" where the data came from the database, and "Maximize" for the table.
  Its heading takes the focus when the step opens (`focus()`).

  <ReviewStep ref="review" :draft="draft" />
-->
<template>
  <section class="review-step" :aria-labelledby="headingId" data-testid="review-step">
    <header class="review-step__header">
      <div class="review-step__heading">
        <h2 :id="headingId" ref="heading" class="review-step__title" tabindex="-1">
          {{ $t('createExecution.steps.review') }}
        </h2>
        <span class="review-step__meta" data-testid="review-step-meta">{{ meta }}</span>
      </div>
      <span class="review-step__spacer" />
      <div class="review-step__actions" data-tour="create-data-actions">
        <span v-if="draft.filtersChanged" class="review-step__stale">
          <CoreIcon name="mdi-alert" :size="16" />
          {{ $t('createExecution.data.filtersChanged') }}
        </span>
        <CorePopover
          v-if="draft.loadFilterFields.length > 0"
          v-model:open="filtersOpen"
          align="end"
          :width="460"
        >
          <template #trigger>
            <CoreButton variant="text" icon="mdi-tune-variant" :text="$t('createExecution.data.loadFilters')" />
          </template>
          <div class="review-step__filters-panel">
            <div class="review-step__filters-head">
              <span class="review-step__filters-title">{{ $t('createExecution.data.loadFilters') }}</span>
              <span class="review-step__filters-hint">{{ $t('createExecution.data.loadFiltersHint') }}</span>
            </div>
            <LoadFiltersForm
              :fields="draft.loadFilterFields"
              :values="filterEdit"
              show-errors
              @change="(key, value) => (filterEdit = { ...filterEdit, [key]: value })"
            />
            <div class="review-step__filters-actions">
              <CoreButton variant="text" :text="$t('createExecution.data.cancel')" @click="filtersOpen = false" />
              <CoreButton
                icon="mdi-refresh"
                :text="$t('createExecution.data.reload')"
                :disabled="filterEditIncomplete"
                @click="applyFilterEdit"
              />
            </div>
          </div>
        </CorePopover>
        <CorePopover v-model:open="excelOpen" align="end">
          <template #trigger>
            <CoreButton variant="outlined" icon="mdi-microsoft-excel" text="Excel" data-testid="data-card-excel" />
          </template>
          <button
            type="button"
            class="review-step__menu-item"
            data-testid="data-card-excel-download"
            @click="excelAction('download')"
          >
            <CoreIcon name="mdi-download" :size="18" />
            {{ $t('projectExecution.downloadExcel') }}
          </button>
          <button
            type="button"
            class="review-step__menu-item"
            data-testid="data-card-excel-upload"
            @click="excelAction('upload')"
          >
            <CoreIcon name="mdi-file-arrow-up-down" :size="18" />
            {{ $t('projectExecution.uploadExcel') }}
          </button>
        </CorePopover>
        <CoreButton
          v-if="shown === 'table' || tables.length === 0"
          variant="icon"
          icon="mdi-window-maximize"
          :aria-label="$t('projectExecution.maximize')"
          :title="$t('projectExecution.maximize')"
          @click="review?.toggleMaximize()"
        />
      </div>
    </header>

    <div ref="body" class="review-step__body" :class="{ 'is-stacked': stacked }">
      <ReviewTableList
        v-if="tables.length > 0"
        v-model="selectedKey"
        class="review-step__list"
        :groups="groups"
        :collapsed="stacked"
      />

      <div class="review-step__content">
        <header v-if="current" class="review-step__table-head" data-testid="review-shown-table">
          <div class="review-step__table-text">
            <h3 ref="tableHeading" class="review-step__table-title" tabindex="-1">{{ current.label }}</h3>
            <p v-if="current.description" class="review-step__table-about">{{ current.description }}</p>
          </div>
          <CoreButton
            v-if="specialView"
            variant="text"
            size="small"
            :icon="shown === 'table' ? VIEW_ICONS[specialView] : 'mdi-table'"
            :text="switchText"
            data-testid="review-view-switch"
            @click="toggleView"
          />
        </header>

        <div class="review-step__tables" data-table-bounds>
          <CreateExecutionReviewInstance
            ref="review"
            :show-toolbar="false"
            :show-tabs="false"
            sentence-case-names
            :table-key="selectedKey"
            :new-execution="draft.execution"
            :instance-errors="draft.dataErrors"
            :external-etl-flow="draft.etlReviewFlow"
            @update:instance="onInstance"
            @update:instance-errors="draft.setDataErrors"
            @update:table-key="selectedKey = $event"
            @reveal="onReveal"
          >
            <template v-if="shown !== 'table'" #view="scope">
              <div class="review-step__view" :data-view="shown" data-testid="review-view">
                <ReviewOverview
                  v-if="shown === 'overview'"
                  :tables="draft.dataSize.tables"
                  :rows="draft.dataSize.rows"
                  :groups="groups"
                  @open="openTable"
                />
                <template v-else-if="current && scope.table.key === current.key">
                  <SettingsList
                    v-if="shown === 'settings' || shown === 'compact'"
                    :rows="settingRows(scope)"
                    :dense="shown === 'compact'"
                    :read-only="!scope.editable"
                    :aria-label="current.label"
                    @update:value="scope.setParameter"
                    @revert="revertSetting(scope, $event)"
                  />
                  <template v-else-if="shown === 'heatmap' && heatmap && heatmapTitles">
                    <TableHeatmap
                      :model="heatmap"
                      :aria-label="current.label"
                      :row-title="heatmapTitles.rows.title"
                      :column-title="heatmapTitles.columns.title"
                      :value-title="heatmapTitles.value.title"
                      :format-row="heatmapTitles.rows.format"
                      :format-column="heatmapTitles.columns.format"
                      :format-value="heatmapTitles.value.format"
                    />
                    <p class="review-step__hint">{{ $t('createExecution.review.heatmap.hint') }}</p>
                  </template>
                </template>
                <div v-if="scope.pendingCount > 0" class="review-step__pending" data-testid="review-pending">
                  <CoreIcon name="mdi-pencil" :size="16" />
                  <span>{{ $t('dataTable.pending.summary', { count: scope.pendingCount }, scope.pendingCount) }}</span>
                  <CoreButton
                    variant="text"
                    size="small"
                    :text="$t('dataTable.pending.review')"
                    data-testid="review-pending-review"
                    @click="scope.reviewChanges()"
                  />
                </div>
              </div>
            </template>
          </CreateExecutionReviewInstance>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CorePopover from '@cornflow-ui/core/components/core/CorePopover.vue'
import LoadFiltersForm from '@cornflow-ui/core/components/create-execution/LoadFiltersForm.vue'
import ReviewOverview from '@cornflow-ui/core/components/create-execution/ReviewOverview.vue'
import ReviewTableList from '@cornflow-ui/core/components/create-execution/ReviewTableList.vue'
import SettingsList, {
  type SettingRow,
} from '@cornflow-ui/core/components/create-execution/SettingsList.vue'
import TableHeatmap from '@cornflow-ui/core/components/create-execution/TableHeatmap.vue'
import CreateExecutionReviewInstance from '@cornflow-ui/core/components/project-execution/CreateExecutionReviewInstance.vue'
import { isEmptyConfigValue } from '@cornflow-ui/core/composables/create-execution/configFieldValues'
import {
  describeReviewTables,
  groupReviewTables,
  type ReviewTable,
  type ReviewTableSource,
} from '@cornflow-ui/core/composables/create-execution/reviewTables'
import type { ExecutionDraftController } from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'
import { useTableChanges } from '@cornflow-ui/core/composables/useTableChanges'
import type { DataColumn } from '@cornflow-ui/core/components/core/data-table/types'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import { cellText, formatCellValue, isEmptyValue } from '@cornflow-ui/core/utils/dataTable'
import {
  buildHeatmap,
  readableName,
  schemaText,
  sentenceCase,
  warnOnce,
  type HeatmapModel,
  type ShownView,
} from '@cornflow-ui/core/utils/tablePresentation'

defineOptions({ name: 'ReviewStep' })

const props = defineProps<{ draft: ExecutionDraftController }>()

const { t, locale } = useI18n()
const store = useGeneralStore()
const tableChanges = useTableChanges()

const headingId = useId()
const heading = ref<HTMLElement | null>(null)
const review = ref<InstanceType<typeof CreateExecutionReviewInstance> | null>(null)
const filtersOpen = ref(false)
const excelOpen = ref(false)
const filterEdit = ref<Record<string, unknown>>({})

const meta = computed(() => {
  const size = t('createExecution.data.size', {
    tables: props.draft.dataSize.tables,
    rows: props.draft.dataSize.rows,
  })
  return props.draft.fromExecution
    ? `${t('createExecution.data.copyOf', { name: props.draft.fromExecution })} · ${size}`
    : size
})

/** The review's Excel actions: download the data, or overwrite it with a workbook. */
function excelAction(action: 'download' | 'upload') {
  excelOpen.value = false
  if (action === 'download') review.value?.downloadExcel()
  else review.value?.uploadExcel()
}

const filterEditIncomplete = computed(() =>
  props.draft.loadFilterFields.some(
    (field: any) => field.required && isEmptyConfigValue(field, filterEdit.value[field.key]),
  ),
)

watch(filtersOpen, (open) => {
  if (!open) return
  filterEdit.value = Object.fromEntries(
    props.draft.loadFilterFields.map((field: any) => [field.key, props.draft.filters[field.key]]),
  )
})

async function applyFilterEdit() {
  for (const [key, value] of Object.entries(filterEdit.value)) props.draft.setFilter(key, value)
  filtersOpen.value = false
  await props.draft.load()
}

// ── The tables, their groups and their views ────────────────────────────────

const VIEW_ICONS: Record<ShownView, string> = {
  settings: 'mdi-tune-variant',
  compact: 'mdi-tune-variant',
  heatmap: 'mdi-grid',
  table: 'mdi-table',
}

/** Under this width the list of tables folds above the data. */
const STACKED_BELOW = 720

const body = ref<HTMLElement | null>(null)
const stacked = ref(false)
let bodyObserver: ResizeObserver | null = null
onMounted(() => {
  if (!body.value || typeof ResizeObserver === 'undefined') return
  bodyObserver = new ResizeObserver(([entry]) => {
    stacked.value = entry.contentRect.width < STACKED_BELOW
  })
  bodyObserver.observe(body.value)
})
onBeforeUnmount(() => bodyObserver?.disconnect())

const text = (value: unknown) => schemaText(value, locale.value)

/** `properties` of the instance schema: one entry per table. */
const schemaTables = computed<Record<string, any>>(() => {
  const schema = (props.draft.execution.instance as any)?.schema
  const root = schema?.instance?.properties ? schema.instance : schema
  return root?.properties ?? {}
})

/** `createExecution.tables` of the app's configuration: group and view of a table, set by the app. */
const tableOverrides = computed(() => {
  const parameters = store.appConfig?.parameters as Record<string, any> | undefined
  const tables = parameters?.createExecution?.tables
  return tables && typeof tables === 'object' ? tables : null
})

const tables = computed<ReviewTable[]>(() =>
  describeReviewTables(
    ((review.value as any)?.tables ?? []) as ReviewTableSource[],
    schemaTables.value,
    tableOverrides.value,
    locale.value,
    text,
  ),
)
const groups = computed(() => groupReviewTables(tables.value))

/** The table on screen; null for the overview. */
const selectedKey = ref<string | null>(null)
const current = computed(() => tables.value.find((table) => table.key === selectedKey.value) ?? null)
/** Tables the user asked to see as a table instead of their own view. */
const asTable = reactive<Record<string, boolean>>({})

// New data may not have the table that was on screen
watch(
  () => tables.value.map((table) => table.key).join('|'),
  () => {
    if (selectedKey.value !== null && !current.value) selectedKey.value = null
  },
)

/** The rows of the table on screen with the pending changes in: for the heatmap. */
const heatmap = computed<HeatmapModel | null>(() => {
  const table = current.value
  if (table?.view !== 'heatmap' || table.declared?.type !== 'heatmap') return null
  const data = (props.draft.execution.instance as any)?.data?.[table.key]
  if (!Array.isArray(data)) return null
  const deleted = new Set(tableChanges.getPendingDeletes(table.key).map(String))
  const rows = [
    ...data.filter((row: any) => !deleted.has(String(row?.id))),
    ...tableChanges.getPendingCreates(table.key).map((create: any) => create.data),
  ]
  const model = buildHeatmap(rows, table.declared, (row, field) =>
    row.id == null
      ? row[field]
      : tableChanges.getCurrentValue(table.key, row.id as string | number, field, row[field]),
  )
  if (!model) {
    warnOnce(
      `Table "${table.key}" is shown as a table, not as a heatmap: a column of its view is missing, a value is not a number, two rows share a cell, or there are too many cells.`,
    )
  }
  return model
})

/** The view of its own the table on screen can have, whatever is shown now. */
const specialView = computed<ShownView | null>(() => {
  const table = current.value
  if (!table || table.view === 'table') return null
  if (table.view === 'heatmap') return heatmap.value ? 'heatmap' : null
  // Settings that come one by one from the database keep the table, which says where from
  if (props.draft.etlReviewFlow?.state?.parameterTableNames?.has(table.key)) return null
  return table.view
})

const shown = computed<'overview' | ShownView>(() => {
  const table = current.value
  if (!table) return 'overview'
  if (asTable[table.key]) return 'table'
  return specialView.value ?? 'table'
})

const switchText = computed(() => {
  if (shown.value !== 'table') return t('createExecution.review.asTable')
  return specialView.value === 'heatmap'
    ? t('createExecution.review.asHeatmap')
    : t('createExecution.review.asSettings')
})

function toggleView() {
  if (current.value) asTable[current.value.key] = shown.value !== 'table'
}

const tableHeading = ref<HTMLElement | null>(null)

/** Opens a table from the overview, with the focus on its name. */
async function openTable(key: string) {
  selectedKey.value = key
  await nextTick()
  tableHeading.value?.focus()
}

/** A pending change is being shown in its table: the grid has to be on screen. */
function onReveal(key: string) {
  selectedKey.value = key
  asTable[key] = true
}

// ── Settings: what was uploaded, and going back to it ───────────────────────

/** The tables of one record as they were uploaded, to tell and undo what changed since. */
const uploaded = shallowRef<Record<string, Record<string, unknown>>>({})

/** New data came in: what it holds is "the uploaded value" from now on. */
function rememberUploaded() {
  const data = ((props.draft.execution.instance as any)?.data ?? {}) as Record<string, unknown>
  uploaded.value = Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value && typeof value === 'object' && !Array.isArray(value))
      .map(([key, value]) => [key, { ...(value as Record<string, unknown>) }]),
  )
  for (const key of Object.keys(asTable)) delete asTable[key]
}

// A load brings new data (files read, the database, a copy of an execution); the data checks and
// the edits applied change the instance too, but what was uploaded stays the same.
watch(
  () => [props.draft.loadStatus, props.draft.reading, props.draft.fromExecution] as const,
  ([status]) => {
    if (status === 'loaded') rememberUploaded()
  },
  { immediate: true },
)

/** The tables give a new instance: the edits applied, or a workbook that overwrites the data. */
function onInstance(instance: unknown, edited?: boolean) {
  props.draft.setInstance(instance)
  if (edited !== true) rememberUploaded()
}

const sameValue = (one: unknown, other: unknown) =>
  (isEmptyValue(one) && isEmptyValue(other)) || cellText(one) === cellText(other)

/** What the table of one record on screen gives the settings list (`view` slot of the tables). */
interface SettingsScope {
  table: { key: string }
  parameters: Array<{ id: string; label: string; unit?: string; column: DataColumn; value: unknown; modified?: boolean }>
  setParameter: (id: string, value: unknown) => void
  revertParameter: (id: string) => void
}

function settingRows(scope: SettingsScope): SettingRow[] {
  const properties = schemaTables.value[scope.table.key]?.properties ?? {}
  const before = uploaded.value[scope.table.key]
  return scope.parameters.map((row) => {
    const schema = properties[row.id]
    return {
      id: row.id,
      label: schema ? readableName(schema.title, row.id, locale.value) : sentenceCase(row.label),
      description: text(schema?.description),
      unit: text(schema?.unit) || row.unit,
      column: row.column,
      value: row.value,
      changed: before ? !sameValue(row.value, before[row.id]) : !!row.modified,
      uploaded: before ? before[row.id] : undefined,
    }
  })
}

/** Back to the uploaded value: the pending edit goes, and an applied one is edited back. */
function revertSetting(scope: SettingsScope, id: string) {
  scope.revertParameter(id)
  const before = uploaded.value[scope.table.key]
  if (!before) return
  const applied = (props.draft.execution.instance as any)?.data?.[scope.table.key]?.[id]
  if (!sameValue(applied, before[id])) scope.setParameter(id, before[id] ?? null)
}

// ── Heatmap: the names of its fields and how their values read ──────────────

const heatmapTitles = computed(() => {
  const table = current.value
  if (table?.declared?.type !== 'heatmap') return null
  const columns = schemaTables.value[table.key]?.items?.properties ?? {}
  const field = (key: string, type?: DataColumn['type']) => {
    const schema = columns[key]
    const column = { type: type ?? (schema?.format === 'date' ? ('date' as const) : ('text' as const)) }
    return {
      title: readableName(schema?.title, key, locale.value),
      format: (value: unknown) => formatCellValue(value, column, locale.value, t) ?? '',
    }
  }
  return {
    rows: field(table.declared.rows),
    columns: field(table.declared.columns),
    value: field(table.declared.value, 'number'),
  }
})

// The launch applies the pending edits ("Apply changes and resolve") through the review.
watch(
  review,
  (component) => {
    props.draft.registerPendingChangesApplier(
      component ? () => component.applyPendingChanges() : null,
    )
  },
  { immediate: true },
)
onBeforeUnmount(() => props.draft.registerPendingChangesApplier(null))

defineExpose({
  /** Moves the focus to the heading of the step. */
  focus: () => heading.value?.focus(),
})
</script>

<style scoped>
.review-step {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  font-family: var(--font-sans);
  color: var(--color-text);
}

.review-step__header {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2.5) calc(var(--spacing) * 6);
  padding: calc(var(--spacing) * 3.5) calc(var(--spacing) * 4) calc(var(--spacing) * 3) calc(var(--spacing) * 5);
}

.review-step__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: calc(var(--spacing) * 2.5);
  min-width: 0;
}

.review-step__title {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
}

.review-step__title:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 4px;
  border-radius: var(--radius-sm);
}

.review-step__meta {
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}

.review-step__spacer {
  flex: 1;
}

.review-step__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2);
}

.review-step__stale {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1);
  font-size: var(--text-sm);
  color: var(--color-warning-strong);
}

.review-step__filters-panel {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3.5);
  padding: calc(var(--spacing) * 2.5);
}

.review-step__filters-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.review-step__filters-title {
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
}

.review-step__filters-hint {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.review-step__filters-actions {
  display: flex;
  justify-content: flex-end;
  gap: calc(var(--spacing) * 2);
}

.review-step__menu-item {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2.5);
  width: 100%;
  min-width: 220px;
  min-height: 40px;
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2.5);
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: var(--text-md);
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.review-step__menu-item:hover {
  background: var(--color-surface-hover);
}

/* The list of tables beside the data; folded above it in a narrow place. */
.review-step__body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(200px, 248px) minmax(0, 1fr);
  border-top: 1px solid var(--color-border-subtle);
}

.review-step__body.is-stacked {
  display: flex;
  flex-direction: column;
  border-top: 0;
}

.review-step__list {
  min-height: 0;
  padding-top: calc(var(--spacing) * 2);
  border-right: 1px solid var(--color-border-subtle);
}

.review-step__body.is-stacked .review-step__list {
  flex: none;
  padding-top: 0;
  border-right: 0;
}

.review-step__content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.review-step__table-head {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--spacing) * 2) calc(var(--spacing) * 4);
  padding: calc(var(--spacing) * 3) calc(var(--spacing) * 4) calc(var(--spacing) * 1);
}

.review-step__table-text {
  flex: 1 1 240px;
  min-width: 0;
}

.review-step__table-title {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--font-weight-medium);
}

.review-step__table-title:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 4px;
  border-radius: var(--radius-sm);
}

.review-step__table-about {
  margin: 2px 0 0;
  max-width: 80ch;
  font-size: var(--text-md);
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.review-step__tables {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 2) calc(var(--spacing) * 1);
}

.review-step__view {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  padding: 0 calc(var(--spacing) * 2) calc(var(--spacing) * 3);
}

.review-step__hint {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.review-step__pending {
  position: sticky;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
  border: 1px solid var(--color-info-border);
  border-radius: var(--radius-md);
  background: var(--color-info-soft);
  font-size: var(--text-md);
  color: var(--color-info-strong);
}

.review-step__tables :deep(.review-instance-container) {
  margin-top: 0;
}
</style>
