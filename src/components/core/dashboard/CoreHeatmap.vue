<!--
  CoreHeatmap: a value for each row and column (resources by hour, stores by week), shaded by how
  big it is, so the full and the idle stand out at a glance. The first column stays in view when
  the table scrolls sideways.
  - `columns`: `{ key, label }`; `rows`: `{ key, label, caption?, cells }`, with `cells` by column
    key. A missing value shows an empty cell.
  - `scale`: `sequential` shades from light to dark in `tone` (primary); `diverging` shades below
    `midpoint` in primary and above it in danger, for what has a right level (100% of capacity).
  - `min` / `max`: the ends of the scale; by default, the smallest and largest values.
  - `formatter` writes the values; `show-values` prints them in the cells.
  - `selectable`: the cells are buttons; `v-model:selected` is the `{ row, column }` picked.
  <CoreHeatmap row-header="Line" :columns="hours" :rows="lines" scale="diverging" :midpoint="100"
    :formatter="(value) => `${value}%`" show-values />
-->
<template>
  <div class="core-heatmap">
    <div class="core-heatmap__scroll">
      <table class="core-heatmap__table">
        <thead>
          <tr>
            <th
              class="core-heatmap__row-head"
              scope="col"
            >
              {{ rowHeader }}
            </th>
            <th
              v-for="column in columns"
              :key="column.key"
              class="core-heatmap__column-head"
              scope="col"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.key"
          >
            <th
              class="core-heatmap__row-label"
              scope="row"
            >
              <span>{{ row.label }}</span>
              <span
                v-if="row.caption"
                class="core-heatmap__row-caption"
              >{{ row.caption }}</span>
            </th>
            <td
              v-for="column in columns"
              :key="column.key"
              class="core-heatmap__cell"
            >
              <component
                :is="selectable && hasValue(row.cells[column.key]) ? 'button' : 'span'"
                class="core-heatmap__swatch"
                :class="[
                  cellTone(row.cells[column.key]),
                  {
                    'is-empty': !hasValue(row.cells[column.key]),
                    'is-strong': strength(row.cells[column.key]) > 55,
                    'is-selected': isSelected(row.key, column.key),
                  },
                ]"
                :style="{ '--heat': `${strength(row.cells[column.key])}%` }"
                :type="selectable && hasValue(row.cells[column.key]) ? 'button' : undefined"
                :aria-pressed="
                  selectable && hasValue(row.cells[column.key])
                    ? isSelected(row.key, column.key)
                    : undefined
                "
                :title="describe(row, column)"
                @click="pick(row.key, column.key, row.cells[column.key])"
              >
                <span
                  v-if="showValues && hasValue(row.cells[column.key])"
                  class="core-heatmap__value"
                >{{ formatter(row.cells[column.key] as number) }}</span>
                <span
                  v-else
                  class="core-heatmap__sr"
                >{{ describe(row, column) }}</span>
              </component>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div
      class="core-heatmap__scale"
      aria-hidden="true"
    >
      <span>{{ formatter(range.min) }}</span>
      <span
        class="core-heatmap__ramp"
        :class="[`core-heatmap__ramp--${scale}`, scale === 'sequential' ? `core-tone--${tone}` : '']"
        :style="scale === 'sequential' ? undefined : { '--mid': `${midShare}%` }"
      />
      <span>{{ formatter(range.max) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  formatChartNumber,
  type CoreChartFormatter,
} from '@cornflow-ui/core/components/core/dashboard/chartModel'
import type { CoreTone } from '@cornflow-ui/core/types/ui'

defineOptions({ name: 'CoreHeatmap' })

/** A column of the heatmap. */
export interface CoreHeatmapColumn {
  key: string
  label: string
}

/** A row of the heatmap, with its values by column key. */
export interface CoreHeatmapRow {
  key: string
  label: string
  caption?: string
  cells: Record<string, number | null | undefined>
}

/** The cell picked, by row and column key. */
export interface CoreHeatmapSelection {
  row: string
  column: string
}

const props = withDefaults(
  defineProps<{
    columns: CoreHeatmapColumn[]
    rows: CoreHeatmapRow[]
    rowHeader?: string
    scale?: 'sequential' | 'diverging'
    tone?: CoreTone
    midpoint?: number
    min?: number
    max?: number
    formatter?: CoreChartFormatter
    showValues?: boolean
    selectable?: boolean
    selected?: CoreHeatmapSelection | null
  }>(),
  {
    rowHeader: '',
    scale: 'sequential',
    tone: 'primary',
    midpoint: undefined,
    min: undefined,
    max: undefined,
    formatter: formatChartNumber,
    showValues: false,
    selectable: false,
    selected: null,
  },
)

const emit = defineEmits<{ 'update:selected': [selection: CoreHeatmapSelection | null] }>()

const hasValue = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const range = computed(() => {
  const values = props.rows.flatMap((row) =>
    props.columns.map((column) => row.cells[column.key]).filter(hasValue),
  )
  return {
    min: props.min ?? (values.length ? Math.min(...values) : 0),
    max: props.max ?? (values.length ? Math.max(...values) : 0),
  }
})

const midpoint = computed(() => props.midpoint ?? (range.value.min + range.value.max) / 2)

const midShare = computed(() => {
  const span = range.value.max - range.value.min
  return span > 0 ? ((midpoint.value - range.value.min) / span) * 100 : 50
})

/** How strongly a value is shaded, 0 to 90 (%). */
function strength(value: number | null | undefined): number {
  if (!hasValue(value)) return 0
  const { min, max } = range.value
  const clamp = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 82) + 8
  if (props.scale === 'sequential') {
    return max > min ? clamp((value - min) / (max - min)) : 50
  }
  const mid = midpoint.value
  if (value >= mid) return max > mid ? clamp((value - mid) / (max - mid)) : 8
  return mid > min ? clamp((mid - value) / (mid - min)) : 8
}

function cellTone(value: number | null | undefined): string {
  if (props.scale === 'sequential') return `core-tone--${props.tone}`
  return hasValue(value) && value > midpoint.value ? 'core-tone--danger' : 'core-tone--primary'
}

const isSelected = (row: string, column: string) =>
  props.selected?.row === row && props.selected?.column === column

function pick(row: string, column: string, value: number | null | undefined) {
  if (!props.selectable || !hasValue(value)) return
  emit('update:selected', isSelected(row, column) ? null : { row, column })
}

function describe(row: CoreHeatmapRow, column: CoreHeatmapColumn): string {
  const value = row.cells[column.key]
  return `${row.label} · ${column.label}: ${hasValue(value) ? props.formatter(value) : '—'}`
}
</script>

<style scoped>
.core-heatmap {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-text);
}

.core-heatmap__scroll {
  overflow-x: auto;
}

.core-heatmap__table {
  border-collapse: separate;
  border-spacing: 2px;
  min-width: 100%;
}

.core-heatmap__row-head,
.core-heatmap__row-label {
  position: sticky;
  left: 0;
  z-index: 1;
  padding: 0 calc(var(--spacing) * 3) 0 0;
  background: var(--color-surface);
  text-align: left;
  white-space: nowrap;
}

.core-heatmap__row-head,
.core-heatmap__column-head {
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.core-heatmap__column-head {
  padding: 0 0 calc(var(--spacing) * 1);
  font-size: var(--text-xs);
  text-align: center;
  white-space: nowrap;
}

.core-heatmap__row-label {
  font-weight: var(--font-weight-regular);
}

.core-heatmap__row-caption {
  display: block;
  font-size: var(--text-xs);
  color: var(--color-text-subtle);
}

.core-heatmap__cell {
  padding: 0;
}

.core-heatmap__swatch {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  min-width: 28px;
  height: 28px;
  margin: 0;
  padding: 0 calc(var(--spacing) * 1);
  border: 0;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--tone) var(--heat), var(--color-surface));
  font: inherit;
  font-size: var(--text-xs);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.core-heatmap__swatch.is-strong {
  color: var(--color-on-primary);
}

.core-heatmap__swatch.is-empty {
  background: var(--color-surface-muted);
}

button.core-heatmap__swatch {
  cursor: pointer;
}

button.core-heatmap__swatch:hover,
button.core-heatmap__swatch:focus-visible,
.core-heatmap__swatch.is-selected {
  outline: 2px solid var(--color-text);
  outline-offset: -1px;
}

.core-heatmap__value {
  white-space: nowrap;
}

.core-heatmap__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.core-heatmap__scale {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

.core-heatmap__ramp {
  width: 120px;
  height: 8px;
  border-radius: var(--radius-full);
}

.core-heatmap__ramp--sequential {
  background: linear-gradient(
    to right,
    color-mix(in srgb, var(--tone) 8%, var(--color-surface)),
    color-mix(in srgb, var(--tone) 90%, var(--color-surface))
  );
}

.core-heatmap__ramp--diverging {
  background: linear-gradient(
    to right,
    color-mix(in srgb, var(--color-primary) 90%, var(--color-surface)) 0%,
    color-mix(in srgb, var(--color-primary) 8%, var(--color-surface)) var(--mid),
    color-mix(in srgb, var(--color-danger) 8%, var(--color-surface)) var(--mid),
    color-mix(in srgb, var(--color-danger) 90%, var(--color-surface)) 100%
  );
}
</style>
