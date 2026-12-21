<!--
  DataStep: the first step of a new execution, where the data comes in.

  The whole step is the drop target: before any file it is the prompt, centred, with "Browse";
  afterwards a drop anywhere on it adds files. `dragging` lights it up while files are dragged
  over the page that holds it.

  Files are read as soon as they are dropped or picked (`draft.readFiles`). The step then lists
  what was understood, one line per source (a sheet of a workbook, a CSV file, a JSON file) with
  the table it became, and what needs the planner: a source that matched no table, a table that
  came from several sources, a required table that is missing, a file that could not be read or
  data that does not follow the schema.

  Where the data comes from the database (`draft.dataSourceMode`), it asks for the load filters
  and brings the data with "Get data", as before.

  <DataStep :draft="draft" @browse="openPicker" @files="takeFiles" />
-->
<template>
  <section
    class="data-step"
    :class="{ 'is-dragging': dragging || over, 'is-dropzone': showDropzone && !usesDatabase }"
    :aria-label="$t('createExecution.dataStep.title')"
    data-testid="data-step"
    :data-dragging="dragging || over ? 'true' : undefined"
    @dragover.prevent="over = true"
    @dragleave="over = false"
    @drop.prevent.stop="onDrop"
  >
    <div v-if="draft.loadStatus === 'loading'" class="data-step__empty" role="status">
      <span class="data-step__empty-icon"><CoreSpinner :size="24" /></span>
      <span class="data-step__empty-title">
        {{ draft.files.length ? $t('createExecution.dataStep.reading') : $t('createExecution.data.loadingDatabase') }}
      </span>
      <span class="data-step__empty-text">{{ $t('createExecution.data.loadingHint') }}</span>
    </div>

    <!-- The data comes from the database, with or without files -->
    <div v-else-if="usesDatabase" class="data-step__empty" data-testid="data-step-database">
      <span class="data-step__empty-icon"><CoreIcon name="mdi-table-large" :size="28" /></span>
      <h2 class="data-step__empty-title">
        {{
          draft.dataSourceMode === 'database-filtered'
            ? $t('createExecution.data.databaseFilteredTitle')
            : $t('createExecution.data.databaseTitle')
        }}
      </h2>
      <span class="data-step__empty-text">
        {{
          draft.dataSourceMode === 'database-filtered'
            ? $t('createExecution.data.databaseFilteredHint')
            : $t('createExecution.data.databaseHint')
        }}
      </span>
      <span v-if="draft.isLoaded" class="data-step__state is-ok" data-testid="data-step-loaded">
        <CoreIcon name="mdi-check-circle" :size="16" />
        {{ $t('createExecution.dataStep.loaded') }} · {{ sizeText }}
      </span>
      <LoadFiltersForm
        v-if="draft.loadFilterFields.length > 0"
        class="data-step__filters"
        :fields="draft.loadFilterFields"
        :values="draft.filters"
        :show-errors="triedToLoad"
        @change="draft.setFilter"
      />
      <span class="data-step__formats" data-testid="data-card-formats">
        <CoreIcon name="mdi-file-document-outline" :size="14" />
        {{ $t('createExecution.data.formats', { formats }) }}
      </span>
      <ul v-if="draft.files.length > 0" class="data-step__files" :aria-label="$t('createExecution.dataStep.files')">
        <li v-for="(file, index) in draft.files" :key="file.name" class="data-step__file">
          <CoreIcon name="mdi-file-outline" :size="16" />
          <span class="data-step__file-name">{{ file.name }}</span>
          <button
            type="button"
            class="data-step__file-remove"
            :aria-label="$t('createExecution.data.removeFile', { name: file.name })"
            @click="draft.removeFile(index)"
          >
            <CoreIcon name="mdi-close" :size="14" />
          </button>
        </li>
      </ul>
      <div class="data-step__actions">
        <CoreButton
          variant="outlined"
          icon="mdi-paperclip"
          :text="$t('createExecution.data.uploadFiles')"
          :title="$t('createExecution.data.uploadHint')"
          @click="$emit('browse')"
        />
        <CoreButton
          :icon="draft.files.length ? 'mdi-tray-arrow-up' : 'mdi-database-arrow-down-outline'"
          :text="draft.files.length ? $t('createExecution.data.loadData') : $t('createExecution.data.getData')"
          :disabled="!draft.canLoad"
          :title="draft.missingRequiredFilters.length ? $t('createExecution.data.fillFilters') : ''"
          data-testid="data-card-get-data"
          @click="load"
        />
      </div>
    </div>

    <!-- Files only, and none yet -->
    <div v-else-if="showDropzone" class="data-step__empty data-step__dropzone" data-testid="data-step-dropzone">
      <span class="data-step__empty-icon"><CoreIcon name="mdi-tray-arrow-up" :size="28" /></span>
      <h2 class="data-step__empty-title">{{ $t('createExecution.dataStep.dropTitle') }}</h2>
      <span class="data-step__empty-text">{{ $t('createExecution.dataStep.dropHint') }}</span>
      <span class="data-step__formats" data-testid="data-card-formats">
        <CoreIcon name="mdi-file-document-outline" :size="14" />
        {{ $t('createExecution.data.formats', { formats }) }}
      </span>
      <CoreButton
        variant="outlined"
        icon="mdi-paperclip"
        :text="$t('createExecution.dataStep.browse')"
        data-testid="data-step-choose"
        @click="$emit('browse')"
      />
    </div>

    <!-- What was understood from the files -->
    <template v-else>
      <header class="data-step__header">
        <h2 class="data-step__title">{{ heading }}</h2>
        <p class="data-step__summary" data-testid="data-step-summary">{{ summary }}</p>
      </header>

      <!-- A file with nothing to list below is still there to take out -->
      <ul v-if="looseFiles.length > 0" class="data-step__files" :aria-label="$t('createExecution.dataStep.files')">
        <li v-for="file in looseFiles" :key="file.name" class="data-step__file">
          <CoreIcon name="mdi-file-outline" :size="16" />
          <span class="data-step__file-name">{{ file.name }}</span>
          <button
            type="button"
            class="data-step__file-remove"
            :aria-label="$t('createExecution.data.removeFile', { name: file.name })"
            :data-testid="`data-step-remove-${file.name}`"
            @click="draft.removeFileAndRead(file.name)"
          >
            <CoreIcon name="mdi-close" :size="14" />
          </button>
        </li>
      </ul>

      <ul class="data-step__list" data-testid="data-step-list">
        <li
          v-for="file in reading?.unreadable ?? []"
          :key="`unreadable:${file.file}`"
          class="data-step__row is-danger"
          data-testid="data-step-unreadable"
        >
          <div class="data-step__row-main">
            <span class="data-step__row-title">{{ file.file }}</span>
            <span class="data-step__state is-danger">
              <CoreIcon name="mdi-alert-circle" :size="16" />
              {{ $t('createExecution.dataStep.unreadable') }}
            </span>
            <span class="data-step__row-text">{{ file.reason }}</span>
          </div>
          <CoreButton
            variant="outlined"
            size="small"
            icon="mdi-close"
            :text="$t('createExecution.dataStep.remove')"
            @click="draft.removeFileAndRead(file.file)"
          />
        </li>

        <li
          v-if="draft.loadErrors"
          class="data-step__row is-danger"
          role="alert"
          data-testid="data-card-errors"
          :data-count="draft.loadErrors.count"
        >
          <div class="data-step__row-main">
            <span class="data-step__state is-danger">
              <CoreIcon name="mdi-alert-circle" :size="16" />
              {{ $t('createExecution.data.errorsTitle', { count: draft.loadErrors.count }, draft.loadErrors.count) }}
            </span>
            <div v-for="group in draft.loadErrors.groups" :key="group.table" class="data-step__errors-group">
              <span class="data-step__errors-table">
                {{ group.title }}<template v-if="filesOfTable(group.table)"> · {{ filesOfTable(group.table) }}</template>
              </span>
              <span v-for="(item, index) in group.items" :key="index">{{ item }}</span>
            </div>
          </div>
          <CoreButton
            v-if="draft.rawLoadErrors?.length"
            variant="text"
            size="small"
            icon="mdi-download"
            :text="$t('createExecution.data.downloadErrors')"
            data-testid="data-card-errors-download"
            @click="downloadErrors"
          />
        </li>

        <li
          v-for="table in requiredMissing"
          :key="`missing:${table}`"
          class="data-step__row is-danger"
          data-testid="data-step-missing-required"
        >
          <div class="data-step__row-main">
            <span class="data-step__row-title">
              {{ $t('createExecution.dataStep.missingRequired', { table: tableTitle(table) }) }}
            </span>
            <span class="data-step__state is-danger">
              <CoreIcon name="mdi-alert-circle" :size="16" />
              {{ $t('createExecution.dataStep.required') }}
            </span>
            <span class="data-step__row-text">{{ $t('createExecution.dataStep.missingRequiredHint') }}</span>
          </div>
        </li>

        <li
          v-for="conflict in reading?.conflicts ?? []"
          :key="`conflict:${conflict.table}`"
          class="data-step__row is-warning"
          data-testid="data-step-conflict"
          :data-table="conflict.table"
        >
          <div class="data-step__row-main">
            <span class="data-step__row-title">
              {{
                $t('createExecution.dataStep.conflictTitle', {
                  table: tableTitle(conflict.table),
                  count: conflict.sources.length,
                })
              }}
            </span>
            <span class="data-step__state is-warning">
              <CoreIcon name="mdi-alert" :size="16" />
              {{ $t('createExecution.dataStep.conflictHint') }}
            </span>
            <CoreRadioGroup
              class="data-step__choice"
              :label="$t('createExecution.dataStep.conflictLabel', { table: tableTitle(conflict.table) })"
              :model-value="conflict.choice"
              :options="conflictOptions(conflict)"
              @update:model-value="draft.chooseTableSource(conflict.table, String($event))"
            />
          </div>
        </li>

        <li
          v-for="row in sourceRows"
          :key="row.key"
          class="data-step__row"
          :class="{ 'is-warning': row.status === 'unmatched' }"
          data-testid="data-step-source"
          :data-status="row.status"
          :data-source="row.label"
        >
          <div class="data-step__row-main">
            <span class="data-step__row-title">
              {{ row.label }}
              <span class="data-step__row-count">· {{ row.size }}</span>
            </span>

            <template v-if="row.status === 'matched'">
              <span class="data-step__state is-ok">
                <CoreIcon name="mdi-check-circle" :size="16" />
                {{ row.tables }}
              </span>
            </template>
            <template v-else-if="row.status === 'matched-by-user'">
              <span class="data-step__state is-ok">
                <CoreIcon name="mdi-check-circle" :size="16" />
                {{ $t('createExecution.dataStep.matchedByYou') }}
              </span>
              <span class="data-step__row-text">{{ row.tables }}</span>
            </template>
            <template v-else-if="row.status === 'unmatched'">
              <span class="data-step__state is-warning">
                <CoreIcon name="mdi-alert" :size="16" />
                {{ $t('createExecution.dataStep.noTable') }}
              </span>
              <span class="data-step__row-text">
                {{
                  $t('createExecution.dataStep.looksLike', {
                    columns: row.source!.columns.slice(0, 4).join(', '),
                    table: tableTitle(row.source!.suggestion!),
                  })
                }}
              </span>
            </template>
            <template v-else>
              <span class="data-step__state is-neutral">
                <CoreIcon name="mdi-minus-circle-outline" :size="16" />
                {{ $t('createExecution.dataStep.leftOut') }}
              </span>
              <span class="data-step__row-text">
                {{
                  row.source!.leftOutByUser
                    ? $t('createExecution.dataStep.leftOutByYou')
                    : $t('createExecution.dataStep.notATable')
                }}
              </span>
            </template>
          </div>

          <div v-if="row.source && row.status !== 'matched'" class="data-step__row-actions">
            <template v-if="row.status === 'unmatched'">
              <CoreButton
                size="small"
                :text="$t('createExecution.dataStep.useAs', { table: tableTitle(row.source.suggestion!) })"
                data-testid="data-step-use-suggestion"
                @click="draft.matchSource(row.source.id, row.source.suggestion)"
              />
            </template>
            <CoreSelect
              v-if="row.status === 'unmatched' || (row.status === 'left-out' && !row.source.leftOutByUser && row.source.columns.length > 0)"
              class="data-step__pick"
              size="small"
              :model-value="null"
              :options="tableOptions"
              :placeholder="
                row.status === 'unmatched'
                  ? $t('createExecution.dataStep.pickTable')
                  : $t('createExecution.dataStep.pickTableLeftOut')
              "
              :aria-label="$t('createExecution.dataStep.pickTableFor', { name: row.label })"
              data-testid="data-step-pick-table"
              @update:model-value="$event && draft.matchSource(row.source.id, String($event))"
            />
            <CoreButton
              v-if="row.status === 'unmatched'"
              variant="text"
              size="small"
              :text="$t('createExecution.dataStep.leaveOut')"
              data-testid="data-step-leave-out"
              @click="draft.matchSource(row.source.id, null)"
            />
            <CoreButton
              v-if="row.status === 'matched-by-user' || row.source.leftOutByUser"
              variant="text"
              size="small"
              icon="mdi-undo"
              :text="$t('createExecution.dataStep.undo')"
              data-testid="data-step-undo"
              @click="draft.undoSourceChoice(row.source.id)"
            />
          </div>
          <CoreButton
            variant="icon"
            size="small"
            icon="mdi-close"
            :aria-label="$t('createExecution.data.removeFile', { name: row.file })"
            :title="$t('createExecution.data.removeFile', { name: row.file })"
            data-testid="data-step-source-remove"
            @click="draft.removeFileAndRead(row.file)"
          />
        </li>

        <li v-if="!reading && draft.isLoaded" class="data-step__row" data-testid="data-step-loaded">
          <div class="data-step__row-main">
            <span class="data-step__row-title">
              {{
                draft.fromExecution
                  ? $t('createExecution.data.copyOf', { name: draft.fromExecution })
                  : $t('createExecution.dataStep.loaded')
              }}
            </span>
            <span class="data-step__state is-ok">
              <CoreIcon name="mdi-check-circle" :size="16" />
              {{ sizeText }}
            </span>
          </div>
        </li>

        <li v-if="optionalMissing.length > 0" class="data-step__row" data-testid="data-step-missing-optional">
          <div class="data-step__row-main">
            <span class="data-step__row-title">
              {{ $t('createExecution.dataStep.missingOptional', { tables: optionalMissing.map(tableTitle).join(', ') }) }}
            </span>
            <span class="data-step__state is-neutral">
              <CoreIcon name="mdi-information-outline" :size="16" />
              {{ $t('createExecution.dataStep.optional') }}
            </span>
            <span class="data-step__row-text">
              {{ $t('createExecution.dataStep.missingOptionalHint', optionalMissing.length) }}
            </span>
          </div>
        </li>
      </ul>

      <CoreAlert
        v-if="draft.loadWarning"
        tone="warning"
        :title="$t('createExecution.data.warningTitle')"
        :message="draft.loadWarning"
        data-testid="data-card-warning"
      />
      <div class="data-step__more" data-testid="data-step-more">
        <CoreIcon name="mdi-tray-arrow-up" :size="20" />
        <span class="data-step__more-text">
          {{
            requiredMissing.length > 0
              ? $t('createExecution.dataStep.moreMissing')
              : $t('createExecution.dataStep.addHint')
          }}
        </span>
        <CoreButton
          variant="outlined"
          size="small"
          icon="mdi-paperclip"
          :text="$t('createExecution.dataStep.browse')"
          data-testid="data-step-browse"
          @click="$emit('browse')"
        />
      </div>
    </template>

    <!-- Loading through the database or the ETL says what went wrong here -->
    <div
      v-if="usesDatabase && draft.loadErrors && draft.loadStatus !== 'loading'"
      class="data-step__row is-danger"
      role="alert"
      data-testid="data-card-errors"
      :data-count="draft.loadErrors.count"
    >
      <div class="data-step__row-main">
        <span class="data-step__state is-danger">
          <CoreIcon name="mdi-alert-circle" :size="16" />
          {{ $t('createExecution.data.errorsTitle', { count: draft.loadErrors.count }, draft.loadErrors.count) }}
        </span>
        <div v-for="group in draft.loadErrors.groups" :key="group.table" class="data-step__errors-group">
          <span class="data-step__errors-table">{{ group.title }}</span>
          <span v-for="(item, index) in group.items" :key="index">{{ item }}</span>
        </div>
      </div>
      <CoreButton
        v-if="draft.rawLoadErrors?.length"
        variant="text"
        size="small"
        icon="mdi-download"
        :text="$t('createExecution.data.downloadErrors')"
        data-testid="data-card-errors-download"
        @click="downloadErrors"
      />
    </div>
    <CoreAlert
      v-if="usesDatabase && draft.loadWarning && draft.loadStatus !== 'loading'"
      tone="warning"
      :title="$t('createExecution.data.warningTitle')"
      :message="draft.loadWarning"
      data-testid="data-card-warning"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CoreAlert from '@cornflow-ui/core/components/core/CoreAlert.vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreRadioGroup, {
  type CoreRadioOption,
} from '@cornflow-ui/core/components/core/CoreRadioGroup.vue'
import CoreSelect from '@cornflow-ui/core/components/core/CoreSelect.vue'
import CoreSpinner from '@cornflow-ui/core/components/core/CoreSpinner.vue'
import LoadFiltersForm from '@cornflow-ui/core/components/create-execution/LoadFiltersForm.vue'
import { useErrorDownload } from '@cornflow-ui/core/composables/useErrorDownload'
import {
  JOIN_SOURCES,
  type ReadSource,
  type TableConflict,
} from '@cornflow-ui/core/composables/create-execution/dataReading'
import type { ExecutionDraftController } from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'
import { showSnackbar } from '@cornflow-ui/core/services/SnackbarService'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import { fileFormatNames } from '@cornflow-ui/core/utils/fileConstants'
import { resolveTitleWithLocale } from '@cornflow-ui/core/utils/i18nUtils'

defineOptions({ name: 'DataStep' })

const props = defineProps<{
  draft: ExecutionDraftController
  /** Files are being dragged over the page: the step shows it takes them. */
  dragging?: boolean
}>()

const emit = defineEmits<{
  /** The user wants to pick files. */
  browse: []
  /** Files were dropped on the step. */
  files: [files: File[]]
}>()

const { t, locale } = useI18n()
const store = useGeneralStore()
const errorDownload = useErrorDownload()

/** Files are being dragged over the step itself. */
const over = ref(false)
const triedToLoad = ref(false)

const reading = computed(() => props.draft.reading)
const usesDatabase = computed(() => props.draft.dataSourceMode !== 'files')
const showDropzone = computed(
  () => props.draft.files.length === 0 && !props.draft.isLoaded && !props.draft.loadErrors,
)

/** The accepted formats as the user knows them: "Excel, JSON or CSV". */
const formats = computed(() =>
  new Intl.ListFormat(locale.value, { type: 'disjunction' }).format(
    fileFormatNames(props.draft.acceptedExtensions),
  ),
)

const tables = computed<Record<string, any>>(
  () => store.schemaConfig?.instanceSchema?.properties ?? {},
)

function tableTitle(table: string): string {
  return resolveTitleWithLocale(tables.value[table]?.title, locale.value, table) || table
}

const tableOptions = computed(() =>
  Object.keys(tables.value).map((table) => ({ value: table, label: tableTitle(table) })),
)

const rowsText = (count: number) => t('createExecution.dataStep.rows', { count }, count)
const sizeText = computed(() =>
  t('createExecution.data.size', {
    tables: props.draft.dataSize.tables,
    rows: props.draft.dataSize.rows,
  }),
)

function sourceLabel(source: Pick<ReadSource, 'file' | 'name' | 'kind'>): string {
  return source.kind === 'file'
    ? source.file
    : t('createExecution.dataStep.sourceIn', { file: source.file, name: source.name })
}

interface SourceRow {
  key: string
  label: string
  size: string
  status: ReadSource['status']
  /** The file it is in: taking the source out takes its file. */
  file: string
  /** The table, or tables, it became. */
  tables: string
  /** The source, for the lines of one source (the actions work on it). */
  source: ReadSource | null
}

/**
 * One line per source. The keys of a JSON file that are tables are one line for the file; a key
 * that needs the planner, or was left out, has its own.
 */
const sourceRows = computed<SourceRow[]>(() => {
  const rows: SourceRow[] = []
  const jsonFiles = new Map<string, ReadSource[]>()
  for (const source of reading.value?.sources ?? []) {
    if (source.kind === 'key' && source.status === 'matched') {
      if (!jsonFiles.has(source.file)) jsonFiles.set(source.file, [])
      jsonFiles.get(source.file)!.push(source)
      continue
    }
    rows.push({
      key: source.id,
      label: sourceLabel(source),
      size: rowsText(source.rows),
      status: source.status,
      file: source.file,
      tables: source.table
        ? t('createExecution.dataStep.matchedAs', { table: tableTitle(source.table) })
        : '',
      source,
    })
  }
  for (const [file, sources] of jsonFiles) {
    const count = sources.length
    rows.push({
      key: `file:${file}`,
      label: file,
      size: `${t('createExecution.dataStep.tables', { count }, count)} · ${rowsText(
        sources.reduce((n, source) => n + source.rows, 0),
      )}`,
      status: 'matched',
      file,
      tables: t('createExecution.dataStep.matchedTables', {
        tables: sources.map((source) => tableTitle(source.table!)).join(', '),
      }),
      source: null,
    })
  }
  // What needs the planner goes first
  const order = { unmatched: 0, 'matched-by-user': 1, matched: 2, 'left-out': 3 }
  return rows.sort((a, b) => order[a.status] - order[b.status])
})

/** The files that have no line of their own: nothing was read from them, and nothing failed. */
const looseFiles = computed(() => {
  const listed = new Set([
    ...(reading.value?.sources ?? []).map((source) => source.file),
    ...(reading.value?.unreadable ?? []).map((file) => file.file),
  ])
  return props.draft.files.filter((file: File) => !listed.has(file.name))
})

const requiredMissing = computed(() =>
  (reading.value?.missing ?? []).filter((m) => m.required).map((m) => m.table),
)
const optionalMissing = computed(() =>
  (reading.value?.missing ?? []).filter((m) => !m.required).map((m) => m.table),
)

function conflictOptions(conflict: TableConflict): CoreRadioOption[] {
  const labelOf = (id: string) => {
    const source = reading.value?.sources.find((s) => s.id === id)
    return source ? sourceLabel(source) : id
  }
  const settings = conflict.kind === 'settings'
  return [
    {
      value: JOIN_SOURCES,
      label: settings
        ? t('createExecution.dataStep.combine')
        : t('createExecution.dataStep.joinRows', {
            counts: conflict.sources.map((source) => source.rows).join(' + '),
          }),
    },
    ...conflict.sources.map((source) => ({
      value: source.id,
      label: settings
        ? t('createExecution.dataStep.useSource', { source: labelOf(source.id) })
        : t('createExecution.dataStep.useOnly', { source: labelOf(source.id) }),
    })),
  ]
}

/** The files a table with schema errors came from. */
function filesOfTable(table: string): string {
  const files = (reading.value?.sources ?? [])
    .filter((source) => source.table === table)
    .map((source) => source.file)
  return [...new Set(files)].join(', ')
}

const heading = computed(() => {
  const count = props.draft.files.length
  if (count === 1) return t('createExecution.dataStep.understoodOne', { file: props.draft.files[0].name })
  if (count > 1) return t('createExecution.dataStep.understoodMany', { count })
  return t('createExecution.dataStep.title')
})

/** What still needs the planner, counting the schema errors as one thing. */
const pending = computed(
  () => props.draft.readingBlockerCount + (props.draft.loadErrors ? 1 : 0),
)

const summary = computed(() => {
  const hint = t('createExecution.dataStep.skipHint')
  if (pending.value > 0) {
    return `${t('createExecution.dataStep.summaryNeeds', { count: pending.value }, pending.value)} ${hint}`
  }
  return props.draft.isLoaded ? `${sizeText.value}. ${hint}` : hint
})

function onDrop(event: DragEvent) {
  over.value = false
  const files = [...(event.dataTransfer?.files ?? [])]
  if (files.length) emit('files', files)
}

async function load() {
  triedToLoad.value = true
  await props.draft.load()
  if (props.draft.isLoaded) props.draft.goToStep('review')
}

const downloadErrors = errorDownload.createDownloadHandler(
  () => props.draft.rawLoadErrors,
  () => showSnackbar(t('projectExecution.steps.step3.loadInstance.errorsDownloadStarted')),
  () => showSnackbar(t('projectExecution.steps.step3.loadInstance.errorsDownloadError'), 'error'),
)
</script>

<style scoped>
.data-step {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 4);
  flex: 1 0 auto;
  box-sizing: border-box;
  min-width: 0;
  padding: calc(var(--spacing) * 5);
  border-radius: var(--radius-lg);
  outline: 2px dashed transparent;
  outline-offset: -6px;
  font-family: var(--font-sans);
  color: var(--color-text);
  transition:
    outline-color var(--duration-base) var(--ease-standard),
    background-color var(--duration-base) var(--ease-standard);
}

/* Before any file, the whole step is the drop zone. */
.data-step.is-dropzone {
  outline-color: var(--color-border-strong);
}

.data-step.is-dragging {
  outline-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 6%, var(--color-surface));
}

.data-step__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(var(--spacing) * 2.5);
  width: 100%;
  max-width: 560px;
  margin: calc(var(--spacing) * 6) auto;
  text-align: center;
}

/* The prompt, in the middle of the step both ways. */
.data-step__dropzone {
  flex: 1;
  justify-content: center;
  margin: 0 auto;
}

.data-step__empty-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: var(--radius-full);
  background: var(--color-neutral-soft);
  color: var(--color-neutral);
}

.data-step__empty-title {
  margin: 0;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
}

.data-step__empty-text {
  font-size: var(--text-md);
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.data-step__formats {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 1);
  font-size: var(--text-sm);
  color: var(--color-text-subtle);
}

.data-step__filters {
  margin-top: calc(var(--spacing) * 2);
}

.data-step__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: calc(var(--spacing) * 2);
  margin-top: calc(var(--spacing) * 2.5);
}

.data-step__header {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);
}

.data-step__title {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
  overflow-wrap: anywhere;
}

.data-step__summary,
.data-step__hint {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.data-step__more {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 3);
  padding: calc(var(--spacing) * 3.5);
  border: 1.5px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
}

.data-step__more-text {
  flex: 1;
  min-width: 200px;
  font-size: var(--text-sm);
}

.data-step__files {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.data-step__file {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  min-height: 28px;
  padding: 0 calc(var(--spacing) * 1) 0 calc(var(--spacing) * 2);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
  font-size: var(--text-sm);
}

.data-step__file-name {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.data-step__file-remove {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
}

.data-step__file-remove:hover {
  background: var(--color-surface-hover);
}

.data-step__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  list-style: none;
}

.data-step__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 3);
  padding: calc(var(--spacing) * 3) calc(var(--spacing) * 3.5);
  border-top: 1px solid var(--color-divider);
}

.data-step__list > .data-step__row:first-child {
  border-top: 0;
  border-radius: var(--radius-md) var(--radius-md) 0 0;
}

.data-step > .data-step__row {
  border: 1px solid var(--color-danger-border);
  border-radius: var(--radius-md);
  text-align: left;
}

.data-step__row.is-warning {
  background: var(--color-warning-soft);
}

.data-step__row.is-danger {
  background: var(--color-danger-soft);
}

.data-step__row-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);
  min-width: 240px;
}

.data-step__row-title {
  font-size: var(--text-md);
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.data-step__row-count {
  font-weight: var(--font-weight-regular);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}

.data-step__row-text {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.data-step__row-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2);
}

.data-step__pick {
  width: 200px;
}

.data-step__choice {
  margin-top: calc(var(--spacing) * 1);
}

.data-step__state {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  font-size: var(--text-sm);
}

.data-step__state.is-ok {
  color: var(--color-success-strong);
}

.data-step__state.is-warning {
  color: var(--color-warning-strong);
}

.data-step__state.is-danger {
  color: var(--color-danger-strong);
}

.data-step__state.is-neutral {
  color: var(--color-text-muted);
}

.data-step__errors-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--text-sm);
  color: var(--color-danger-strong);
}

.data-step__errors-table {
  font-weight: var(--font-weight-bold);
}
</style>
