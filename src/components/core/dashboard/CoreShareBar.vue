<!--
  CoreShareBar: how a whole splits into parts, as one bar (orders by channel, hours by kind of
  shift). Lighter than a donut where there is little room: in a table row or under a figure.
  - `segments`: `{ key, label, value }` and an optional `color`; their shares are worked out from
    the values. Parts with no value take no room.
  - `formatter` writes the values in the legend; each entry shows its value and its share.
  - `hide-legend` leaves only the bar; each part still says its label and share when hovered.
  <CoreShareBar :segments="[
    { key: 'store', label: 'Store', value: 640 },
    { key: 'online', label: 'Online', value: 360 },
  ]" />
-->
<template>
  <div
    ref="root"
    class="core-share-bar"
  >
    <div
      class="core-share-bar__track"
      :style="{ height: `${height}px` }"
      role="img"
      :aria-label="summary"
    >
      <span
        v-for="part in parts"
        :key="part.key"
        class="core-share-bar__part"
        :style="{ flexGrow: part.value, background: part.color }"
        :title="`${part.label} · ${part.share}`"
      />
    </div>
    <CoreChartLegend
      v-if="!hideLegend"
      :items="legendItems"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import CoreChartLegend, {
  type CoreChartLegendItem,
} from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'
import {
  formatChartNumber,
  seriesColors,
  type CoreChartFormatter,
} from '@cornflow-ui/core/components/core/dashboard/chartModel'
import { currentLocale } from '@cornflow-ui/core/plugins/i18n'
import { useChartTheme } from '@cornflow-ui/core/composables/useChartTheme'

defineOptions({ name: 'CoreShareBar' })

/** A part of the whole. */
export interface CoreShareSegment {
  key: string
  label: string
  value: number
  color?: string
}

const props = withDefaults(
  defineProps<{
    segments: CoreShareSegment[]
    formatter?: CoreChartFormatter
    height?: number
    hideLegend?: boolean
  }>(),
  { formatter: formatChartNumber, height: 12, hideLegend: false },
)

const root = ref<HTMLElement | null>(null)
const { palette } = useChartTheme(root)

const parts = computed(() => {
  const colors = seriesColors(palette.value, props.segments)
  const total = props.segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0)
  const percent = new Intl.NumberFormat(currentLocale.value, {
    style: 'percent',
    maximumFractionDigits: 1,
  })
  return props.segments
    .map((segment, index) => ({
      ...segment,
      value: Math.max(0, segment.value),
      color: colors[index],
      share: percent.format(total ? Math.max(0, segment.value) / total : 0),
    }))
    .filter((segment) => segment.value > 0)
})

const legendItems = computed<CoreChartLegendItem[]>(() =>
  parts.value.map((part) => ({
    key: part.key,
    label: part.label,
    color: part.color,
    value: `${props.formatter(part.value)} · ${part.share}`,
  })),
)

const summary = computed(() => parts.value.map((part) => `${part.label} ${part.share}`).join(', '))
</script>

<style scoped>
.core-share-bar {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
}

.core-share-bar__track {
  display: flex;
  gap: 2px;
  overflow: hidden;
  border-radius: var(--radius-full);
  background: var(--color-surface-muted);
}

.core-share-bar__part {
  flex-basis: 0;
  min-width: 2px;
}
</style>
