<template>
  <div class="catalog-section">
    <h1 class="catalog-section__title">Map layers</h1>
    <p class="catalog-section__lead">
      A map is a CoreMap with layers inside: areas coloured by a figure, heat, routes and points.
      Each layer is optional and has its own options; the tools on the left show or hide them,
      change the base map, go full screen and pick an area.
    </p>

    <CatalogBlock
      name="CoreMap · CoreMapAreas · CoreMapHeat · CoreMapRoutes · CoreMapPoints"
      api="CoreMap: controls (layers | fullscreen | area) · baseMaps (CORE_MAP_TILES) · v-model:selected · slot detail ({ point, route, area, item, kind }) · slot legend → select-area · ready — layers: label · name (the selection is { layer, id }) · visible; CoreMapPoints: points (icon?) · cluster · clusterUntil · labels; CoreMapRoutes: routes (progress?, icon?) · arrows · animated; CoreMapAreas: areas (polygon | center + radius) · geojson · values · valueKey · midpoint · scaleLabel · formatter; CoreMapHeat: points (weight?) · radius · blur · max · scaleLabel"
      note="Zoom in to break the client clusters apart. Pick a zone, a depot, a client or a trip to open its detail; the area tool picks the clients and zones inside a rectangle."
    >
      <div class="samples">
        <div class="options">
          <CoreSwitch
            v-model="showLabels"
            label="Depot names"
          />
          <CoreSwitch
            v-model="clusterClients"
            label="Cluster clients"
          />
          <CoreSwitch
            v-model="animated"
            label="Animated trips"
          />
          <CoreSwitch
            v-model="diverging"
            label="Zones against target"
          />
        </div>
        <CoreCard
          title="Distribution network"
          :subtitle="areaSummary"
          flush
        >
          <CoreMap
            v-model:selected="picked"
            :height="520"
            :base-maps="baseMaps"
            :controls="['layers', 'fullscreen', 'area']"
            label="Zones, orders, trips, depots and clients"
            @select-area="area = $event"
          >
            <CoreMapAreas
              label="Zones"
              name="zones"
              :areas="zones"
              :scale-label="diverging ? 'Demand vs target' : 'Demand'"
              :midpoint="diverging ? 0 : undefined"
              :formatter="diverging ? signed : thousands"
            />
            <CoreMapAreas
              label="Depot reach"
              :areas="reach"
              :opacity="0.12"
              :visible="false"
            />
            <CoreMapHeat
              label="Orders"
              scale-label="Orders"
              :points="orders"
              :visible="false"
            />
            <CoreMapRoutes
              label="Trips"
              :routes="trips"
              arrows
              :animated="animated"
            />
            <CoreMapPoints
              label="Clients"
              name="clients"
              :points="clients"
              :cluster="clusterClients"
            />
            <CoreMapPoints
              label="Depots"
              name="depots"
              :points="depots"
              :labels="showLabels"
            />
            <template #detail="{ point, route, area: zone }">
              <template v-if="point">
                <p class="detail-title">{{ point.label }}</p>
                <p class="detail-text">{{ point.detail }}</p>
              </template>
              <template v-else-if="route">
                <p class="detail-title">{{ route.label }}</p>
                <p class="detail-text">{{ route.detail }}</p>
                <CoreProgressBar
                  v-if="route.progress !== undefined"
                  :value="route.progress * 100"
                />
              </template>
              <template v-else-if="zone">
                <p class="detail-title">{{ zone.label }}</p>
                <p class="detail-text">
                  {{ diverging ? 'Against target' : 'Demand' }}:
                  {{ diverging ? signed(zone.value ?? 0) : thousands(zone.value ?? 0) }}
                </p>
              </template>
            </template>
          </CoreMap>
        </CoreCard>
        <p class="summary">
          Picked: <code>{{ picked == null ? '—' : JSON.stringify(picked) }}</code>
        </p>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="CoreMap (simple)"
      api="points · routes · legend — the same map with no layers inside"
    >
      <div class="samples">
        <CoreMap
          :height="300"
          :points="depots.map(({ icon, ...depot }) => depot)"
          :routes="trips.slice(0, 1).map(({ progress, ...trip }) => trip)"
          :legend="[{ key: 'depot', label: 'Depot', color: 'var(--color-primary)' }]"
        />
      </div>
    </CatalogBlock>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import CoreCard from '@cornflow-ui/core/components/core/CoreCard.vue'
import CoreProgressBar from '@cornflow-ui/core/components/core/CoreProgressBar.vue'
import CoreSwitch from '@cornflow-ui/core/components/core/CoreSwitch.vue'
import CoreMap, { type CoreMapAreaSelection } from '@cornflow-ui/core/components/core/dashboard/CoreMap.vue'
import CoreMapAreas, { type CoreMapArea } from '@cornflow-ui/core/components/core/dashboard/CoreMapAreas.vue'
import CoreMapHeat, { type CoreMapHeatPoint } from '@cornflow-ui/core/components/core/dashboard/CoreMapHeat.vue'
import CoreMapPoints, { type CoreMapPoint } from '@cornflow-ui/core/components/core/dashboard/CoreMapPoints.vue'
import CoreMapRoutes, { type CoreMapRoute } from '@cornflow-ui/core/components/core/dashboard/CoreMapRoutes.vue'
import { CORE_MAP_TILES, type CoreMapLatLng, type CoreMapSelection } from '@cornflow-ui/core/components/core/dashboard/mapModel'
import CatalogBlock from '../CatalogBlock.vue'

/** The same numbers on every load. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const random = seeded(42)

const baseMaps = [CORE_MAP_TILES.streets, CORE_MAP_TILES.light, CORE_MAP_TILES.dark, CORE_MAP_TILES.satellite]

const showLabels = ref(true)
const clusterClients = ref(true)
const animated = ref(false)
const diverging = ref(false)
const picked = ref<CoreMapSelection | null>(null)
const area = ref<CoreMapAreaSelection | null>(null)

const thousands = (value: number) => `${Math.round(value).toLocaleString('en')} u`
const signed = (value: number) => `${value > 0 ? '+' : ''}${Math.round(value)}%`

/* Zones: a grid of uneven cells over the region, each with its demand. */

const ORIGIN: CoreMapLatLng = [45.6, 3.4]
const CELL = { lat: 1.1, lng: 1.6 }

const corner = (row: number, column: number): CoreMapLatLng => {
  const wobble = (row * 7 + column * 13) % 5
  return [
    ORIGIN[0] + row * CELL.lat + (row % 4 ? (wobble - 2) * 0.12 : 0),
    ORIGIN[1] + column * CELL.lng + (column % 6 ? (wobble - 2) * 0.16 : 0),
  ]
}

const zoneNames = ['Hills', 'Valley', 'Lakes', 'Coast', 'Plains', 'Forest', 'Ridge', 'Delta', 'Moor', 'Basin', 'Heath', 'Cliffs']

const zoneFigures = Array.from({ length: 12 }, (_, index) => ({
  demand: 1200 + Math.round(random() * 8800),
  vsTarget: Math.round((random() - 0.45) * 60),
  index,
}))

const zones = computed<CoreMapArea[]>(() =>
  zoneFigures.map(({ demand, vsTarget, index }) => {
    const row = Math.floor(index / 4)
    const column = index % 4
    return {
      id: `zone-${index + 1}`,
      label: `${zoneNames[index]} zone`,
      value: diverging.value ? vsTarget : demand,
      polygon: [corner(row, column), corner(row, column + 1), corner(row + 1, column + 1), corner(row + 1, column)],
    }
  }),
)

/* Depots, their reach, and the clients around them. */

const depotPlaces: CoreMapLatLng[] = [
  [46.4, 4.4],
  [47.3, 7.4],
  [46.0, 8.3],
  [48.1, 5.2],
]

const depots: CoreMapPoint[] = depotPlaces.map(([lat, lng], index) => ({
  id: `depot-${index + 1}`,
  lat,
  lng,
  label: `Depot ${['North', 'East', 'South', 'West'][index]}`,
  detail: `${180 + index * 45} orders today · ${3 + index} trucks`,
  icon: 'mdi-warehouse',
  tone: 'primary',
}))

const reach: CoreMapArea[] = depotPlaces.map((center, index) => ({
  id: `reach-${index + 1}`,
  label: `Reach of ${depots[index].label}`,
  center,
  radius: 70_000,
  tone: 'info',
}))

const clients: CoreMapPoint[] = Array.from({ length: 320 }, (_, index) => {
  const [lat, lng] = depotPlaces[index % depotPlaces.length]
  const angle = random() * Math.PI * 2
  const spread = Math.sqrt(random()) * 1.1
  const late = random() < 0.12
  return {
    id: `client-${index + 1}`,
    lat: lat + Math.sin(angle) * spread * 0.7,
    lng: lng + Math.cos(angle) * spread,
    label: `Client ${index + 1}`,
    detail: late ? 'Delivery late' : 'On time',
    tone: late ? 'danger' : 'success',
    size: 9,
  }
})

/* Orders as heat, gathered around a few towns. */

const orders: CoreMapHeatPoint[] = Array.from({ length: 600 }, (_, index) => {
  const [lat, lng] = depotPlaces[index % 3]
  const spread = (random() + random() + random() - 1.5) * 0.9
  const turn = random() * Math.PI * 2
  return { lat: lat + Math.sin(turn) * spread, lng: lng + Math.cos(turn) * spread * 1.4, weight: 1 + Math.round(random() * 4) }
})

/* Trips between depots and clients. */

const trips: CoreMapRoute[] = [
  {
    id: 'trip-1',
    label: 'Trip 1 · North → East',
    detail: '62% done · 3 stops left',
    path: [depotPlaces[0], [46.9, 5.6], [47.1, 6.5], depotPlaces[1]],
    progress: 0.62,
    icon: 'mdi-truck-fast',
  },
  {
    id: 'trip-2',
    label: 'Trip 2 · East → South',
    detail: 'Leaves at 14:00',
    path: [depotPlaces[1], [46.8, 7.9], depotPlaces[2]],
  },
  {
    id: 'trip-3',
    label: 'Trip 3 · West loop',
    detail: 'Planned',
    path: [depotPlaces[3], [48.4, 6.2], [47.7, 6.1], [47.6, 4.9], depotPlaces[3]],
    dashed: true,
  },
]

const areaSummary = computed(() => {
  if (!area.value) return 'Use the area tool to pick clients and zones'
  const clientsInside = area.value.items.filter((item) => item.layer === 'clients').length
  const zonesInside = area.value.items.filter((item) => item.layer === 'zones').length
  return `${clientsInside} clients and ${zonesInside} zones in the area picked`
})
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

.options {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 6);
}

.summary {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.detail-title {
  margin: 0 0 calc(var(--spacing) * 1);
  font-weight: var(--font-weight-medium);
}

.detail-text {
  margin: 0 0 calc(var(--spacing) * 2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
