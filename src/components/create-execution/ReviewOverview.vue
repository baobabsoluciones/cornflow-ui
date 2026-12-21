<!--
  ReviewOverview: what was read, at a glance: how many tables and rows, and the tables in their
  groups with the rows of each. A table opens from here (`open`).

  <ReviewOverview :tables="18" :rows="714" :groups="groups" @open="tableKey = $event" />
-->
<template>
  <div class="review-overview" data-testid="review-overview" :data-tables="tables" :data-rows="rows">
    <h3 class="review-overview__title">{{ $t('createExecution.review.read') }}</h3>
    <dl class="review-overview__facts">
      <div class="review-overview__fact" data-testid="review-overview-tables">
        <dd>{{ formatCount(tables) }}</dd>
        <dt>{{ $t('createExecution.review.tablesRead', tables) }}</dt>
      </div>
      <div class="review-overview__fact" data-testid="review-overview-rows">
        <dd>{{ formatCount(rows) }}</dd>
        <dt>{{ $t('createExecution.review.rowsRead', rows) }}</dt>
      </div>
    </dl>

    <template v-if="groups.length > 0">
      <h3 class="review-overview__title">{{ $t('createExecution.review.tables') }}</h3>
      <div class="review-overview__groups">
        <section
          v-for="group in groups"
          :key="group.name"
          class="review-overview__group"
          data-testid="review-overview-group"
        >
          <header v-if="groups.length > 1" class="review-overview__group-head">
            <h4 class="review-overview__group-name">
              {{ group.name || $t('createExecution.review.otherGroup') }}
            </h4>
            <span class="review-overview__group-count">
              {{ $t('createExecution.review.tablesCount', { n: group.tables.length }, group.tables.length) }}
            </span>
          </header>
          <ul class="review-overview__tables">
            <li v-for="table in group.tables" :key="table.key">
              <button
                type="button"
                class="review-overview__table"
                :data-testid="`review-overview-table-${table.key}`"
                @click="emit('open', table.key)"
              >
                <span class="review-overview__table-name">{{ table.label }}</span>
                <span class="review-overview__table-size">{{ sizeText(table) }}</span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type {
  ReviewTable,
  ReviewTableGroup,
} from '@cornflow-ui/core/composables/create-execution/reviewTables'

defineOptions({ name: 'ReviewOverview' })

defineProps<{
  /** Tables and rows read. */
  tables: number
  rows: number
  groups: ReviewTableGroup[]
}>()

const emit = defineEmits<{ open: [key: string] }>()

const { t, locale } = useI18n()

const formatCount = (count: number) => new Intl.NumberFormat(locale.value).format(count)

const sizeText = (table: ReviewTable) =>
  t(
    table.isObject ? 'createExecution.review.settingsCount' : 'createExecution.review.rowsCount',
    { n: formatCount(table.rows) },
    table.rows,
  )
</script>

<style scoped>
.review-overview {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3) calc(var(--spacing) * 5);
  font-family: var(--font-sans);
  color: var(--color-text);
}

.review-overview__title {
  margin: calc(var(--spacing) * 2) 0 0;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
}

.review-overview__facts {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 3);
  margin: 0;
}

.review-overview__fact {
  display: flex;
  flex-direction: column;
  min-width: 120px;
  padding: calc(var(--spacing) * 3) calc(var(--spacing) * 4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.review-overview__fact dd {
  margin: 0;
  font-size: var(--text-2xl);
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.review-overview__fact dt {
  font-size: var(--text-md);
  color: var(--color-text-muted);
}

.review-overview__groups {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: calc(var(--spacing) * 3);
  align-items: start;
}

.review-overview__group {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);
  padding: calc(var(--spacing) * 3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.review-overview__group-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: calc(var(--spacing) * 2);
  padding: 0 calc(var(--spacing) * 2) calc(var(--spacing) * 1);
}

.review-overview__group-name {
  margin: 0;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
}

.review-overview__group-count {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.review-overview__tables {
  margin: 0;
  padding: 0;
  list-style: none;
}

.review-overview__table {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: calc(var(--spacing) * 3);
  width: 100%;
  min-height: 30px;
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2);
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: var(--text-md);
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.review-overview__table:hover {
  background: var(--color-surface-hover);
}

.review-overview__table:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.review-overview__table-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.review-overview__table-size {
  flex: none;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}
</style>
