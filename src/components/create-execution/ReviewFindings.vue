<!--
  ReviewFindings: what the data checks found, at the top of the review's overview. One entry per
  check that found something, errors first: whether it is an error or only worth a look (an icon
  and a text, not the colour alone), the check's title and description from the checks schema, and
  how many rows it found, or the value of a check that returns a single one.

  - A finding that says where it is in the data has "Show the rows" (`show`).
  - One that does not shows its own rows in place ("See what it found").
  - While the checks run, or when they could not, it says so; findings of the data before the
    last change are told as such.
  - The `actions` slot adds actions to a finding (`{ finding }`).

  <ReviewFindings :findings="draft.checks.results" :status="draft.checks.status" @show="showRows" />
-->
<template>
  <section class="review-findings" data-testid="review-findings" :data-status="status" :aria-labelledby="titleId">
    <h3 :id="titleId" class="review-findings__title" tabindex="-1">{{ $t('createExecution.findings.title') }}</h3>

    <p v-if="note" class="review-findings__note" data-testid="review-findings-note">
      <CoreSpinner v-if="busy" :size="14" />
      <CoreIcon v-else :name="noteIcon" :size="16" />
      <span>{{ note }}</span>
    </p>

    <ul v-if="shown.length > 0" class="review-findings__list" :class="{ 'is-stale': !current }">
      <li
        v-for="finding in shown"
        :key="finding.key"
        class="review-findings__item"
        :class="`is-${finding.kind}`"
        :data-testid="`finding-${finding.key}`"
        :data-kind="finding.kind"
      >
        <span class="review-findings__kind">
          <CoreIcon :name="finding.kind === 'error' ? 'mdi-alert-circle' : 'mdi-alert'" :size="18" />
          <span>{{ kindText(finding) }}</span>
        </span>
        <div class="review-findings__text">
          <h4 class="review-findings__name">{{ finding.title }}</h4>
          <p v-if="finding.description" class="review-findings__about">{{ finding.description }}</p>
          <p class="review-findings__count" :data-testid="`finding-${finding.key}-count`">{{ countText(finding) }}</p>
        </div>
        <div class="review-findings__actions">
          <CoreButton
            v-if="finding.target"
            variant="outlined"
            size="small"
            icon="mdi-table-arrow-right"
            :text="finding.target.properties.length > 0 ? $t('createExecution.findings.showSetting') : $t('createExecution.findings.showRows')"
            :aria-label="`${finding.title}: ${finding.target.properties.length > 0 ? $t('createExecution.findings.showSetting') : $t('createExecution.findings.showRows')}`"
            :data-testid="`finding-${finding.key}-show`"
            @click="emit('show', finding)"
          />
          <CoreButton
            v-else-if="finding.value === undefined"
            variant="text"
            size="small"
            :icon="open[finding.key] ? 'mdi-chevron-up' : 'mdi-chevron-down'"
            :text="open[finding.key] ? $t('createExecution.findings.hideOwnRows') : $t('createExecution.findings.seeOwnRows')"
            :aria-expanded="!!open[finding.key]"
            :aria-label="`${finding.title}: ${open[finding.key] ? $t('createExecution.findings.hideOwnRows') : $t('createExecution.findings.seeOwnRows')}`"
            :data-testid="`finding-${finding.key}-toggle`"
            @click="open[finding.key] = !open[finding.key]"
          />
          <slot name="actions" :finding="finding" />
        </div>
        <div
          v-if="!finding.target && finding.value === undefined && open[finding.key]"
          class="review-findings__rows"
          :data-testid="`finding-${finding.key}-rows`"
        >
          <table>
            <caption class="review-findings__sr">{{ finding.title }}</caption>
            <thead>
              <tr>
                <th v-for="column in finding.columns" :key="column.key" scope="col">{{ column.title }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(record, index) in finding.records.slice(0, MAX_ROWS)" :key="index">
                <td v-for="column in finding.columns" :key="column.key">{{ cell(record[column.key]) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="finding.records.length > MAX_ROWS" class="review-findings__more">
            {{ $t('createExecution.checks.showing', { shown: MAX_ROWS, total: finding.records.length }) }}
          </p>
        </div>
      </li>
    </ul>

    <CoreButton
      v-if="status === 'failed' || status === 'timeout'"
      class="review-findings__again"
      variant="outlined"
      size="small"
      icon="mdi-refresh"
      :text="$t('createExecution.checks.runAgain')"
      data-testid="review-findings-run"
      @click="emit('run')"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreSpinner from '@cornflow-ui/core/components/core/CoreSpinner.vue'
import type { CheckFinding } from '@cornflow-ui/core/composables/create-execution/checkResults'
import { checksAreCurrent } from '@cornflow-ui/core/composables/create-execution/checksStatusText'
import type { ChecksStatus } from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'

defineOptions({ name: 'ReviewFindings' })

const props = withDefaults(
  defineProps<{
    findings: CheckFinding[]
    status: ChecksStatus
    /** Why the last run could not be done, when the backend said. */
    failure?: string | null
  }>(),
  { failure: null },
)

const emit = defineEmits<{ show: [finding: CheckFinding]; run: [] }>()

/** Rows of a finding shown in place; the rest are counted. */
const MAX_ROWS = 50

const { t, locale } = useI18n()
const titleId = useId()
/** Findings whose own rows are open. */
const open = reactive<Record<string, boolean>>({})

const current = computed(() => checksAreCurrent(props.status))
const busy = computed(() => props.status === 'queued' || props.status === 'running')
/** A run that could not be done says nothing about the data: what was found before is not listed. */
const shown = computed(() =>
  props.status === 'failed' || props.status === 'timeout' || props.status === 'none' ? [] : props.findings,
)

const note = computed(() => {
  const before = shown.value.length > 0
  switch (props.status) {
    case 'queued':
    case 'running':
      return before ? t('createExecution.findings.beforeChange') : t('createExecution.findings.checking')
    case 'stale':
      return before ? t('createExecution.findings.beforeChange') : t('createExecution.checks.staleHint')
    case 'ok':
      return t('createExecution.findings.none')
    case 'failed':
      return props.failure
        ? `${t('createExecution.checks.failed')}: ${props.failure}`
        : `${t('createExecution.checks.failed')}. ${t('createExecution.checks.failedHint')}`
    case 'timeout':
      return `${t('createExecution.checks.timeout')}. ${t('createExecution.checks.timeoutHint')}`
    case 'none':
      return t('createExecution.findings.checking')
    default:
      return ''
  }
})

const noteIcon = computed(() => {
  if (props.status === 'ok') return 'mdi-check-circle'
  if (props.status === 'failed' || props.status === 'timeout') return 'mdi-alert-octagon-outline'
  return 'mdi-history'
})

const kindText = (finding: CheckFinding) =>
  finding.kind === 'error' ? t('createExecution.findings.error') : t('createExecution.findings.warning')

const cell = (value: unknown) => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return new Intl.NumberFormat(locale.value).format(value)
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function countText(finding: CheckFinding) {
  if (finding.value !== undefined) return t('createExecution.findings.value', { value: cell(finding.value) })
  const count = finding.records.length
  return t('createExecution.findings.rows', { count: new Intl.NumberFormat(locale.value).format(count) }, count)
}
</script>

<style scoped>
.review-findings {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2.5);
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3) 0;
  font-family: var(--font-sans);
  color: var(--color-text);
  container-type: inline-size;
}

.review-findings__title {
  margin: calc(var(--spacing) * 2) 0 0;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
}

.review-findings__note {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  margin: 0;
  font-size: var(--text-md);
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.review-findings__list {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.review-findings__list.is-stale {
  opacity: 0.65;
}

.review-findings__item {
  display: grid;
  grid-template-columns: minmax(120px, max-content) minmax(0, 1fr) auto;
  align-items: start;
  gap: calc(var(--spacing) * 2) calc(var(--spacing) * 4);
  padding: calc(var(--spacing) * 3) calc(var(--spacing) * 4);
  border: 1px solid var(--color-border);
  border-left-width: 4px;
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.review-findings__item.is-error {
  border-left-color: var(--color-danger);
}

.review-findings__item.is-warning {
  border-left-color: var(--color-warning);
}

.review-findings__kind {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  font-size: var(--text-sm);
  font-weight: var(--font-weight-bold);
}

.review-findings__item.is-error .review-findings__kind {
  color: var(--color-danger-strong);
}

.review-findings__item.is-warning .review-findings__kind {
  color: var(--color-warning-strong);
}

.review-findings__text {
  min-width: 0;
}

.review-findings__name {
  margin: 0;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.review-findings__about {
  margin: 2px 0 0;
  max-width: 80ch;
  font-size: var(--text-md);
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.review-findings__count {
  margin: calc(var(--spacing) * 1) 0 0;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}

.review-findings__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: calc(var(--spacing) * 2);
}

.review-findings__rows {
  grid-column: 1 / -1;
  max-height: 280px;
  overflow: auto;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
}

.review-findings__rows table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
}

.review-findings__rows th,
.review-findings__rows td {
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2.5);
  border-bottom: 1px solid var(--color-divider);
  text-align: left;
  white-space: nowrap;
}

.review-findings__rows th {
  position: sticky;
  top: 0;
  background: var(--color-surface-muted, var(--color-surface));
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.review-findings__more {
  margin: 0;
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2.5);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.review-findings__again {
  align-self: flex-start;
}

.review-findings__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@container (max-width: 560px) {
  .review-findings__item {
    grid-template-columns: minmax(0, 1fr);
  }

  .review-findings__actions {
    justify-content: flex-start;
  }
}
</style>
