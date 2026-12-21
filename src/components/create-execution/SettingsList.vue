<!--
  SettingsList: a table of one record (parameters, requirements, penalties…) as settings to read
  and change, one per line: its name, what it does and its value, with the unit when there is one.

  - A changed setting says so with an icon and a text, shows the value that was uploaded and
    offers to go back to it (`revert`).
  - A setting the data checks found something about says so with an icon and a text (`finding`).
  - Numbers are typed with the language's separators and checked when the field is left or Enter
    is pressed; a wrong one keeps what was typed and says why below.
  - `dense` lays the same settings out as a compact table (Setting, Value, What it does), for a
    table with many of them.
  - `readOnly` shows the values as text.

  <SettingsList :rows="rows" @update:value="set" @revert="revert" />
-->
<template>
  <div
    class="settings-list"
    :class="{ 'is-dense': dense }"
    data-testid="settings-list"
    :data-layout="dense ? 'table' : 'list'"
  >
    <div v-if="dense" class="settings-list__head" aria-hidden="true">
      <span>{{ $t('createExecution.review.setting.name') }}</span>
      <span>{{ $t('createExecution.review.setting.value') }}</span>
      <span>{{ $t('createExecution.review.setting.about') }}</span>
    </div>
    <ul class="settings-list__rows" :aria-label="ariaLabel || undefined">
      <li
        v-for="row in rows"
        :key="row.id"
        class="settings-list__row"
        :class="{ 'is-changed': row.changed, [`is-${row.finding?.kind}`]: !!row.finding }"
        :data-testid="`setting-${row.id}`"
      >
        <label :for="`${uid}-${row.id}`" class="settings-list__name">{{ row.label }}</label>
        <p v-if="row.description" :id="`${uid}-${row.id}-about`" class="settings-list__about">
          {{ row.description }}
        </p>
        <span v-else class="settings-list__about" />

        <div class="settings-list__value">
          <span v-if="readOnly" class="settings-list__text">
            {{ shownValue(row, row.value) }}
            <span v-if="row.unit" class="settings-list__unit">{{ row.unit }}</span>
          </span>
          <template v-else>
            <span v-if="isChoice(row)" class="settings-list__choice">
              <CoreSelect
                :id="`${uid}-${row.id}`"
                size="small"
                :model-value="row.value"
                :options="choicesOf(row)"
                :placeholder="row.column.required ? $t('dataTable.parameters.choose') : $t('dataTable.parameters.empty')"
                :clearable="!row.column.required"
                :aria-describedby="describedBy(row)"
                :data-testid="`setting-${row.id}-value`"
                @update:model-value="commit(row, $event)"
              />
              <span v-if="row.unit" class="settings-list__unit">{{ row.unit }}</span>
            </span>
            <CoreTextField
              v-else
              :id="`${uid}-${row.id}`"
              size="small"
              lazy
              class="settings-list__field"
              :class="{ 'is-number': row.column.type === 'number' }"
              :type="row.column.type === 'date' ? 'date' : 'text'"
              :model-value="drafts[row.id] ?? toEditText(row.value, row.column, locale)"
              :suffix="row.unit ?? ''"
              :invalid="!!errors[row.id]"
              :inputmode="row.column.type === 'number' ? 'decimal' : undefined"
              :aria-describedby="describedBy(row)"
              :data-testid="`setting-${row.id}-value`"
              @update:model-value="commitText(row, $event)"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <span v-if="errors[row.id]" :id="`${uid}-${row.id}-error`" class="settings-list__error">
              {{ $t(errors[row.id]) }}
            </span>
          </template>

          <span
            v-if="row.finding"
            class="settings-list__finding"
            :class="`is-${row.finding.kind}`"
            :data-testid="`setting-${row.id}-finding`"
          >
            <CoreIcon :name="row.finding.kind === 'error' ? 'mdi-alert-circle' : 'mdi-alert'" :size="14" />
            <span>
              {{ row.finding.kind === 'error' ? $t('createExecution.findings.error') : $t('createExecution.findings.warning') }}:
              {{ row.finding.title }}
            </span>
          </span>

          <span v-if="row.changed" class="settings-list__changed" :data-testid="`setting-${row.id}-changed`">
            <CoreIcon name="mdi-pencil" :size="14" />
            <span>
              {{ $t('createExecution.review.setting.changed') }}
              <template v-if="row.uploaded !== undefined">
                ·
                {{
                  $t('createExecution.review.setting.uploaded', {
                    value: shownValue(row, row.uploaded) ?? $t('createExecution.review.setting.empty'),
                  })
                }}
              </template>
            </span>
            <button
              v-if="!readOnly"
              type="button"
              class="settings-list__revert"
              :aria-label="`${row.label}: ${$t('createExecution.review.setting.revert')}`"
              :data-testid="`setting-${row.id}-revert`"
              @click="revert(row)"
            >
              <CoreIcon name="mdi-undo" :size="14" />
              {{ $t('createExecution.review.setting.revert') }}
            </button>
          </span>
        </div>
      </li>
    </ul>
    <CoreEmptyState v-if="rows.length === 0" icon="mdi-tune-variant" :title="$t('dataTable.parameters.none')" />
  </div>
</template>

<script setup lang="ts">
import { reactive, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import CoreEmptyState from '@cornflow-ui/core/components/core/CoreEmptyState.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreSelect from '@cornflow-ui/core/components/core/CoreSelect.vue'
import CoreTextField from '@cornflow-ui/core/components/core/CoreTextField.vue'
import type { DataColumn, DataColumnOption } from '@cornflow-ui/core/components/core/data-table/types'
import { formatCellValue, parseCellInput, toEditText } from '@cornflow-ui/core/utils/dataTable'

defineOptions({ name: 'SettingsList' })

export interface SettingRow {
  id: string
  /** Its name, from the schema's title. */
  label: string
  /** What it does, from the schema's description. */
  description?: string
  unit?: string
  /** Type, options and `required` of the value. */
  column: DataColumn
  value: unknown
  /** The value is not the one that was uploaded. */
  changed?: boolean
  /** The value that was uploaded, shown when it changed. */
  uploaded?: unknown
  /** What a data check found about it: an error or something worth a look, and the check's title. */
  finding?: { kind: 'error' | 'warning'; title: string } | null
}

withDefaults(
  defineProps<{
    rows: SettingRow[]
    dense?: boolean
    readOnly?: boolean
    ariaLabel?: string
  }>(),
  { dense: false, readOnly: false, ariaLabel: '' },
)

const emit = defineEmits<{
  'update:value': [id: string, value: unknown]
  revert: [id: string]
}>()

const { t, locale } = useI18n()
const uid = useId()

/** What was typed in a field that did not pass, so it stays until fixed. */
const drafts = reactive<Record<string, string>>({})
/** The i18n key of what is wrong with a field. */
const errors = reactive<Record<string, string>>({})

const isChoice = (row: SettingRow) =>
  row.column.type === 'list' || row.column.type === 'boolean' || row.column.type === 'switch'

function choicesOf(row: SettingRow): DataColumnOption[] {
  if (row.column.type === 'list') return row.column.options ?? []
  return [
    { value: true, label: t('table.yes') },
    { value: false, label: t('table.no') },
  ]
}

const shownValue = (row: SettingRow, value: unknown) => formatCellValue(value, row.column, locale.value, t)

function describedBy(row: SettingRow): string | undefined {
  const ids = [
    row.description ? `${uid}-${row.id}-about` : '',
    errors[row.id] ? `${uid}-${row.id}-error` : '',
  ].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}

function clear(id: string) {
  delete drafts[id]
  delete errors[id]
}

function commit(row: SettingRow, value: unknown) {
  clear(row.id)
  if (value === row.value) return
  emit('update:value', row.id, value)
}

function commitText(row: SettingRow, raw: string | number | null) {
  const parsed = parseCellInput(raw, row.column, locale.value)
  if ('error' in parsed) {
    drafts[row.id] = raw === null ? '' : String(raw)
    errors[row.id] = parsed.error
    return
  }
  commit(row, parsed.value)
}

function revert(row: SettingRow) {
  clear(row.id)
  emit('revert', row.id)
}
</script>

<style scoped>
.settings-list {
  display: flex;
  flex-direction: column;
  font-family: var(--font-sans);
  color: var(--color-text);
  container-type: inline-size;
}

.settings-list__rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* A setting per line: name and explanation on the left, the value on the right. */
.settings-list__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(180px, 260px);
  grid-template-areas:
    'name value'
    'about value';
  align-items: start;
  gap: calc(var(--spacing) * 0.5) calc(var(--spacing) * 6);
  padding: calc(var(--spacing) * 3.5) calc(var(--spacing) * 1);
  border-bottom: 1px solid var(--color-border-subtle);
}

.settings-list__row:last-child {
  border-bottom: 0;
}

.settings-list__name {
  grid-area: name;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.settings-list__about {
  grid-area: about;
  margin: 0;
  max-width: 68ch;
  font-size: var(--text-md);
  line-height: 1.45;
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.settings-list__value {
  grid-area: value;
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1.5);
  min-width: 0;
}

.settings-list__choice,
.settings-list__text {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  font-size: var(--text-base);
  font-variant-numeric: tabular-nums;
}

.settings-list__choice > :first-child {
  flex: 1;
  min-width: 0;
}

.settings-list__field.is-number :deep(input) {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.settings-list__unit {
  flex: none;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.settings-list__error {
  font-size: var(--text-sm);
  color: var(--color-danger-strong);
}

.settings-list__finding {
  display: flex;
  align-items: flex-start;
  gap: calc(var(--spacing) * 1.5);
  font-size: var(--text-sm);
  font-weight: var(--font-weight-medium);
  text-wrap: pretty;
}

.settings-list__finding.is-error {
  color: var(--color-danger-strong);
}

.settings-list__finding.is-warning {
  color: var(--color-warning-strong);
}

.settings-list__changed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 1) calc(var(--spacing) * 1.5);
  font-size: var(--text-sm);
  color: var(--color-info-strong);
}

.settings-list__revert {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 1);
  min-height: 24px;
  padding: 0 calc(var(--spacing) * 1.5);
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
  cursor: pointer;
}

.settings-list__revert:hover {
  background: var(--color-surface-hover);
}

.settings-list__revert:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

/* Many settings: the same pieces as the columns of a compact table. */
.settings-list__head,
.settings-list.is-dense .settings-list__row {
  display: grid;
  grid-template-columns: minmax(140px, 1.2fr) minmax(150px, 220px) minmax(0, 2fr);
  grid-template-areas: 'name value about';
  align-items: center;
  gap: calc(var(--spacing) * 4);
}

.settings-list__head {
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
  border-bottom: 1px solid var(--color-border);
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  background: var(--color-surface-muted);
  font-size: var(--text-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.settings-list.is-dense .settings-list__row {
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 3);
}

.settings-list.is-dense .settings-list__name {
  font-size: var(--text-md);
}

.settings-list.is-dense .settings-list__about {
  font-size: var(--text-sm);
}

/* A narrow place: everything in one column. */
@container (max-width: 560px) {
  .settings-list__head {
    display: none;
  }

  .settings-list__row,
  .settings-list.is-dense .settings-list__row {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'name'
      'about'
      'value';
    gap: calc(var(--spacing) * 1.5);
  }
}
</style>
