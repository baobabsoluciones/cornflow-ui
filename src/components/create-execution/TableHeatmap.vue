<!--
  TableHeatmap: a table of one number per pair of values (the demand per day and hour) as a
  grid, to see it at a glance. It is read-only: the values are edited in the table.

  - One cell per row and column value, with its number and a tint from the surface (the lowest
    value) to the primary colour (the highest). The text of each cell is the dark or the light
    one, whichever can be read on its tint (WCAG AA).
  - The grid takes one tab stop; the arrow keys, Home and End move between cells, and each cell
    is read with its row, its column and its value.

  <TableHeatmap :model="model" row-title="Day" column-title="Hour" value-title="Demand" />
-->
<template>
  <div ref="root" class="table-heatmap" data-testid="table-heatmap">
    <div class="table-heatmap__scroll">
      <table class="table-heatmap__grid" role="grid" :aria-label="ariaLabel || undefined" @keydown="onKeydown">
        <thead>
          <tr role="row">
            <th scope="col" role="columnheader" class="table-heatmap__corner">
              <span class="table-heatmap__corner-row">{{ rowTitle }}</span>
              <span class="table-heatmap__corner-column">{{ columnTitle }}</span>
            </th>
            <th
              v-for="(column, c) in model.columns"
              :key="c"
              scope="col"
              role="columnheader"
              class="table-heatmap__column"
            >
              {{ formatColumn(column) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in model.rows" :key="r" role="row">
            <th scope="row" role="rowheader" class="table-heatmap__row">{{ formatRow(row) }}</th>
            <td
              v-for="(value, c) in model.cells[r]"
              :key="c"
              role="gridcell"
              class="table-heatmap__cell"
              :class="{ 'is-empty': value === null }"
              :style="cellStyle(value)"
              :tabindex="active.row === r && active.column === c ? 0 : -1"
              :aria-label="cellLabel(r, c, value)"
              :data-cell="`${r}:${c}`"
              @focus="setActive(r, c)"
            >
              {{ value === null ? '–' : formatValue(value) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="table-heatmap__legend">
      <span class="table-heatmap__scale" :style="{ background: scale }" aria-hidden="true" />
      {{
        $t('createExecution.review.heatmap.scale', {
          value: valueTitle,
          min: formatValue(model.min),
          max: formatValue(model.max),
        })
      }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  mixRgb,
  parseCssColor,
  readableTextColor,
  rgbText,
  type Rgb,
} from '@cornflow-ui/core/utils/colorContrast'
import type { HeatmapModel } from '@cornflow-ui/core/utils/tablePresentation'

defineOptions({ name: 'TableHeatmap' })

const props = withDefaults(
  defineProps<{
    model: HeatmapModel
    rowTitle: string
    columnTitle: string
    valueTitle: string
    ariaLabel?: string
    formatRow?: (value: unknown) => string
    formatColumn?: (value: unknown) => string
    formatValue?: (value: number) => string
  }>(),
  {
    ariaLabel: '',
    formatRow: (value: unknown) => String(value),
    formatColumn: (value: unknown) => String(value),
    formatValue: (value: number) => String(value),
  },
)

const { t } = useI18n()

// ── The tints ────────────────────────────────────────────────────────────────

/** The lightest tint keeps a little of the primary, so a cell is told from the page. */
const LIGHTEST = 0.06

/** The colours of the theme the tints are made from, as the tokens resolve where the grid is. */
interface Palette {
  surface: Rgb
  primary: Rgb
  text: Rgb
  onPrimary: Rgb
}

/** The tokens' own values, for where they cannot be read (no styles loaded). */
const DEFAULT_PALETTE: Palette = {
  surface: [255, 255, 255],
  primary: [27, 94, 138],
  text: [64, 64, 64],
  onPrimary: [255, 255, 255],
}

const root = ref<HTMLElement | null>(null)
const palette = shallowRef<Palette>(DEFAULT_PALETTE)

/** Reads a colour token through a probe, so `var()` and `color-mix()` come back as a colour. */
function readPalette() {
  const host = root.value
  if (!host) return
  const probe = document.createElement('span')
  probe.style.display = 'none'
  host.appendChild(probe)
  const read = (token: string, fallback: Rgb): Rgb => {
    probe.style.color = ''
    probe.style.color = `var(${token})`
    return parseCssColor(getComputedStyle(probe).color) ?? fallback
  }
  palette.value = {
    surface: read('--color-surface', DEFAULT_PALETTE.surface),
    primary: read('--color-primary', DEFAULT_PALETTE.primary),
    text: read('--color-text', DEFAULT_PALETTE.text),
    onPrimary: read('--color-on-primary', DEFAULT_PALETTE.onPrimary),
  }
  probe.remove()
}

// The theme can change while the grid is on screen (dark mode, another palette)
let themeObserver: MutationObserver | null = null
onMounted(() => {
  readPalette()
  if (typeof MutationObserver === 'undefined') return
  themeObserver = new MutationObserver(readPalette)
  const watched = { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] }
  themeObserver.observe(document.documentElement, watched)
  themeObserver.observe(document.body, watched)
})
onBeforeUnmount(() => themeObserver?.disconnect())

/** Where a value falls between the lowest (0) and the highest (1). */
function share(value: number): number {
  const { min, max } = props.model
  return max > min ? (value - min) / (max - min) : 0
}

const tintOf = (amount: number) =>
  mixRgb(palette.value.surface, palette.value.primary, LIGHTEST + (1 - LIGHTEST) * amount)

function cellStyle(value: number | null) {
  if (value === null) return undefined
  const background = tintOf(share(value))
  const color = readableTextColor(background, [palette.value.text, palette.value.onPrimary])
  return { backgroundColor: rgbText(background), color: rgbText(color) }
}

const scale = computed(
  () => `linear-gradient(to right, ${rgbText(tintOf(0))}, ${rgbText(tintOf(1))})`,
)

// ── Reading and moving ───────────────────────────────────────────────────────

function cellLabel(row: number, column: number, value: number | null): string {
  return t('createExecution.review.heatmap.cell', {
    rowTitle: props.rowTitle,
    row: props.formatRow(props.model.rows[row]),
    columnTitle: props.columnTitle,
    column: props.formatColumn(props.model.columns[column]),
    valueTitle: props.valueTitle,
    value: value === null ? t('createExecution.review.heatmap.empty') : props.formatValue(value),
  })
}

/** The cell that takes the tab stop. */
const active = reactive({ row: 0, column: 0 })

function setActive(row: number, column: number) {
  active.row = row
  active.column = column
}

const MOVES: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

async function onKeydown(event: KeyboardEvent) {
  const lastRow = props.model.rows.length - 1
  const lastColumn = props.model.columns.length - 1
  let { row, column } = active
  if (MOVES[event.key]) {
    row = Math.min(lastRow, Math.max(0, row + MOVES[event.key][0]))
    column = Math.min(lastColumn, Math.max(0, column + MOVES[event.key][1]))
  } else if (event.key === 'Home') {
    column = 0
    if (event.ctrlKey) row = 0
  } else if (event.key === 'End') {
    column = lastColumn
    if (event.ctrlKey) row = lastRow
  } else {
    return
  }
  event.preventDefault()
  setActive(row, column)
  await nextTick()
  root.value?.querySelector<HTMLElement>(`[data-cell="${row}:${column}"]`)?.focus()
}
</script>

<style scoped>
.table-heatmap {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
  font-family: var(--font-sans);
  color: var(--color-text);
}

.table-heatmap__scroll {
  max-width: 100%;
  overflow: auto;
}

.table-heatmap__grid {
  border-collapse: separate;
  border-spacing: 2px;
  font-size: var(--text-md);
  font-variant-numeric: tabular-nums;
}

.table-heatmap__column,
.table-heatmap__row,
.table-heatmap__corner {
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2);
  background: var(--color-surface);
  font-size: var(--text-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
  white-space: nowrap;
}

.table-heatmap__column {
  position: sticky;
  top: 0;
  z-index: 1;
  text-align: center;
}

.table-heatmap__row {
  position: sticky;
  left: 0;
  z-index: 1;
  text-align: left;
}

.table-heatmap__corner {
  position: sticky;
  top: 0;
  left: 0;
  z-index: 2;
  text-align: left;
}

.table-heatmap__corner-row::after {
  content: ' / ';
  color: var(--color-text-subtle);
}

.table-heatmap__cell {
  min-width: 44px;
  height: 36px;
  padding: 0 calc(var(--spacing) * 2);
  border-radius: var(--radius-sm);
  text-align: center;
  cursor: default;
}

.table-heatmap__cell.is-empty {
  background: var(--color-surface-muted);
  color: var(--color-text-muted);
}

.table-heatmap__cell:focus-visible {
  outline: 2px solid var(--color-text);
  outline-offset: 1px;
}

.table-heatmap__legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.table-heatmap__scale {
  flex: none;
  width: 96px;
  height: 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
}
</style>
