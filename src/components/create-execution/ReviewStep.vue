<!--
  ReviewStep: the second step of a new execution, where the data that was read is looked at and
  edited before launching. It shows the tables (`CreateExecutionReviewInstance`) with the Excel
  menu (download the data, or overwrite it with a workbook), "Load filters" where the data came
  from the database, and "Maximize". Its heading takes the focus when the step opens (`focus()`).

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
          variant="icon"
          icon="mdi-window-maximize"
          :aria-label="$t('projectExecution.maximize')"
          :title="$t('projectExecution.maximize')"
          @click="review?.toggleMaximize()"
        />
      </div>
    </header>

    <div class="review-step__tables" data-table-bounds>
      <CreateExecutionReviewInstance
        ref="review"
        :show-toolbar="false"
        :new-execution="draft.execution"
        :instance-errors="draft.dataErrors"
        :external-etl-flow="draft.etlReviewFlow"
        @update:instance="draft.setInstance"
        @update:instance-errors="draft.setDataErrors"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CorePopover from '@cornflow-ui/core/components/core/CorePopover.vue'
import LoadFiltersForm from '@cornflow-ui/core/components/create-execution/LoadFiltersForm.vue'
import CreateExecutionReviewInstance from '@cornflow-ui/core/components/project-execution/CreateExecutionReviewInstance.vue'
import { isEmptyConfigValue } from '@cornflow-ui/core/composables/create-execution/configFieldValues'
import type { ExecutionDraftController } from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'

defineOptions({ name: 'ReviewStep' })

const props = defineProps<{ draft: ExecutionDraftController }>()

const { t } = useI18n()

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

.review-step__tables {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 2) calc(var(--spacing) * 1);
}

.review-step__tables :deep(.review-instance-container) {
  margin-top: 0;
}
</style>
