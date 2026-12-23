<!--
  CoreKpiRow: the headline figures of a dashboard side by side, as many per line as fit, at least
  `min-width` px each; they wrap on narrow screens.
  - `items`: the KPIs, as CoreKpiTile takes them; or CoreKpiTile elements in the default slot.
  - `loading`: every tile shows its placeholders.
  - `variant`: `card` (each tile on its surface) or `plain` (inside a CoreCard).
  <CoreKpiRow :items="[
    { label: 'Units short', value: '1,240', delta: '-12%', goodWhen: 'down' },
    { label: 'Capacity used', value: '96%', caption: 'of 2,200 a week' },
  ]" />
-->
<template>
  <div
    class="core-kpi-row"
    :style="{ gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth}px, 1fr))` }"
  >
    <slot>
      <CoreKpiTile
        v-for="item in items"
        :key="item.key ?? item.label"
        v-bind="item"
        :variant="variant"
        :loading="loading"
      />
    </slot>
  </div>
</template>

<script setup lang="ts">
import CoreKpiTile, {
  type CoreKpiItem,
} from '@cornflow-ui/core/components/core/dashboard/CoreKpiTile.vue'

defineOptions({ name: 'CoreKpiRow' })

withDefaults(
  defineProps<{
    items?: CoreKpiItem[]
    minWidth?: number
    loading?: boolean
    variant?: 'card' | 'plain'
  }>(),
  { items: () => [], minWidth: 200, loading: false, variant: 'card' },
)
</script>

<style scoped>
.core-kpi-row {
  display: grid;
  gap: calc(var(--spacing) * 4);
  min-width: 0;
}
</style>
