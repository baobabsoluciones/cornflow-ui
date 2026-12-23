<template>
  <div class="catalog-section">
    <h1 class="catalog-section__title">Maps and filters</h1>
    <p class="catalog-section__lead">
      The filters of a dashboard, declared as data and kept by useDashboardFilters, and the map
      of its places. Here the filters narrow the depots on the map and the chart under it.
    </p>

    <CatalogBlock
      name="CoreFilterBar · useDashboardFilters"
      api="fields ({ key, label, type: select | multi | dateRange | segmented | search, … }[]) · v-model · defaults · title · sticky · slot actions → reset"
      note="Reset shows while a filter differs from its default. useDashboardFilters filters rows in the browser and can keep the filters in the URL."
    >
      <div class="samples">
        <CoreFilterBar
          v-model="filters"
          :fields="fields"
          :defaults="defaults"
          title="Filters"
        >
          <template #actions>
            <CoreButton
              variant="outlined"
              size="small"
              icon="mdi-microsoft-excel"
              text="Export"
            />
          </template>
        </CoreFilterBar>
        <p class="filters-summary">
          {{ rows.length }} of {{ depots.length }} depots · {{ activeCount }} filters set ·
          <code>{{ JSON.stringify(filters) }}</code>
        </p>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="CoreMap"
      api="points ({ id, lat, lng, label?, detail?, tone?, color?, size? }[]) · routes ({ id, path, label?, tone?, color?, dashed? }[]) · v-model:selected · height · bounds · legend · tiles · scrollZoom · maxFitZoom · label · slot detail · focus(id)"
      note="Click a depot or a route to pick it; a second click or Escape lets it go. The view fits what is drawn."
    >
      <div class="samples">
        <CoreCard
          title="Depots"
          :subtitle="`${rows.length} shown`"
          flush
          :empty="!rows.length && 'No depot matches the filters'"
        >
          <CoreMap
            v-model:selected="picked"
            :points="mapPoints"
            :routes="showRoutes ? routes : []"
            :legend="legend"
            :height="420"
            label="Depots and their routes"
          >
            <template #detail="{ point, route }">
              <template v-if="point">
                <p class="detail-title">
                  {{ point.label }}
                </p>
                <CoreDescriptionList
                  :min-column-width="100"
                  :items="[
                    { label: 'Region', value: depotOf(point.id)?.region },
                    { label: 'Stock', value: `${depotOf(point.id)?.stock} u` },
                    { label: 'Opened', value: depotOf(point.id)?.opened },
                  ]"
                />
              </template>
              <p
                v-else-if="route"
                class="detail-title"
              >
                {{ route.label }}
              </p>
            </template>
          </CoreMap>
          <template #actions>
            <CoreSwitch
              v-model="showRoutes"
              label="Routes"
            />
          </template>
        </CoreCard>
        <CoreCard
          title="Stock by depot"
          subtitle="The depots the filters leave"
          :empty="!rows.length"
        >
          <CoreBarChart
            :categories="rows.map((row) => row.name)"
            :series="[{ key: 'stock', name: 'Stock', data: rows.map((row) => row.stock) }]"
            :formatter="(value) => `${value} u`"
            :height="220"
            @select="picked = rows[$event.index].id"
          />
        </CoreCard>
      </div>
    </CatalogBlock>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreCard from '@cornflow-ui/core/components/core/CoreCard.vue'
import CoreDescriptionList from '@cornflow-ui/core/components/core/CoreDescriptionList.vue'
import CoreSwitch from '@cornflow-ui/core/components/core/CoreSwitch.vue'
import CoreBarChart from '@cornflow-ui/core/components/core/dashboard/CoreBarChart.vue'
import CoreFilterBar from '@cornflow-ui/core/components/core/dashboard/CoreFilterBar.vue'
import CoreMap, {
  type CoreMapPoint,
  type CoreMapRoute,
} from '@cornflow-ui/core/components/core/dashboard/CoreMap.vue'
import type { CoreFilterField } from '@cornflow-ui/core/components/core/dashboard/filterModel'
import { useDashboardFilters } from '@cornflow-ui/core/composables/useDashboardFilters'
import CatalogBlock from '../CatalogBlock.vue'

interface Depot {
  id: number
  name: string
  region: string
  products: string[]
  stock: number
  opened: string
  lat: number
  lng: number
}

const regions = ['North', 'South', 'East', 'West']
const productNames = ['Bolts', 'Brackets', 'Cables', 'Clamps', 'Gears', 'Hinges', 'Nuts', 'Pipes', 'Springs', 'Valves']

const depots: Depot[] = Array.from({ length: 14 }, (_, index) => ({
  id: index + 1,
  name: `Depot ${index + 1}`,
  region: regions[index % regions.length],
  products: productNames.filter((_, product) => (product + index) % 3 === 0),
  stock: 200 + ((index * 137) % 900),
  opened: `2026-0${(index % 9) + 1}-1${index % 9}`,
  lat: 47 + Math.sin(index * 1.7) * 2.4,
  lng: 8 + Math.cos(index * 1.3) * 4.2,
}))

const fields: CoreFilterField[] = [
  {
    key: 'region',
    label: 'Region',
    type: 'select',
    options: regions.map((region) => ({
      value: region,
      title: region,
      count: depots.filter((depot) => depot.region === region).length,
    })),
  },
  {
    key: 'products',
    label: 'Products',
    type: 'multi',
    options: productNames.map((product) => ({ value: product, title: product })),
  },
  {
    key: 'opened',
    label: 'Opened',
    type: 'dateRange',
    min: '2026-01-01',
    max: '2026-12-31',
    presets: [
      { key: 'h1', label: 'First half', from: '2026-01-01', to: '2026-06-30' },
      { key: 'h2', label: 'Second half', from: '2026-07-01', to: '2026-12-31' },
    ],
  },
  {
    key: 'stock',
    label: 'Stock',
    type: 'segmented',
    options: [
      { value: 'all', label: 'All' },
      { value: 'low', label: 'Low' },
    ],
    allValue: 'all',
    accessor: (depot: Depot) => (depot.stock < 500 ? 'low' : 'high'),
  },
  { key: 'search', label: 'Search depots', type: 'search', placeholder: 'Search depots' },
]

const defaults = { stock: 'all' }

const { filters, activeCount, filterRows } = useDashboardFilters(fields, { defaults })

const rows = computed(() => filterRows(depots))

const depotOf = (id: string | number) => depots.find((depot) => depot.id === id)

const toneOf = (depot: Depot) => (depot.stock < 400 ? 'danger' : depot.stock < 700 ? 'warning' : 'success')

const mapPoints = computed<CoreMapPoint[]>(() =>
  rows.value.map((depot) => ({
    id: depot.id,
    lat: depot.lat,
    lng: depot.lng,
    label: depot.name,
    detail: `${depot.region} · ${depot.stock} u`,
    tone: toneOf(depot),
    size: 14,
  })),
)

const showRoutes = ref(true)
const routes = computed<CoreMapRoute[]>(() => {
  const shown = rows.value
  if (shown.length < 3) return []
  const half = Math.ceil(shown.length / 2)
  return [
    { id: 'r1', label: 'Route 1', path: shown.slice(0, half).map((depot) => [depot.lat, depot.lng]) },
    {
      id: 'r2',
      label: 'Route 2 (planned)',
      dashed: true,
      path: shown.slice(half - 1).map((depot) => [depot.lat, depot.lng]),
    },
  ]
})

const legend = [
  { key: 'ok', label: 'Stock over 700', color: 'var(--color-success)' },
  { key: 'mid', label: '400 – 700', color: 'var(--color-warning)' },
  { key: 'low', label: 'Under 400', color: 'var(--color-danger-strong)' },
]

const picked = ref<string | number | null>(null)
</script>

<style scoped>
.catalog-section__lead {
  margin: 0;
  color: var(--color-text-muted);
}

.samples {
  display: flex;
  flex: 1 1 100%;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
}

.filters-summary {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.detail-title {
  margin: 0 0 calc(var(--spacing) * 2);
  font-weight: var(--font-weight-medium);
}
</style>
