<!--
  PremiumViewZone: what premium modules mount in a zone of a core view (`viewSlots` of a
  `PremiumModule`). Renders each component in order, with the slot's own `props` and the zone's
  `props` on top. Renders nothing when no module fills the zone.

  <PremiumViewZone view="execution-history" zone="row-tags" :props="{ execution }" />
-->
<template>
  <component
    :is="entry.component"
    v-for="(entry, index) in entries"
    :key="`${zone}-${index}`"
    v-bind="{ ...entry.props, ...props }"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getPremiumViewSlots } from '@cornflow-ui/core/plugins/extensions'
import type { PremiumView } from '@cornflow-ui/core/types/extension'

defineOptions({ name: 'PremiumViewZone' })

const zoneProps = withDefaults(
  defineProps<{
    view: PremiumView
    zone: string
    /** Props every component of the zone gets. */
    props?: Record<string, unknown>
  }>(),
  { props: () => ({}) },
)

const entries = computed(() => getPremiumViewSlots(zoneProps.view, zoneProps.zone))
</script>
