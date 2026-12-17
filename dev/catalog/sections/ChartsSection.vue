<template>
  <div class="catalog-section">
    <h1 class="catalog-section__title">Charts and KPIs</h1>
    <p class="catalog-section__lead">
      Charts that take the numbers of a dashboard (series, categories, thresholds) and draw them in
      the app's colours, in light and dark. The page formats the values; the charts lay them out.
    </p>

    <CatalogBlock
      name="CoreKpiRow · CoreKpiTile"
      api="label · value · delta · trend · goodWhen (up | down | none) · deltaLabel · caption · icon · tone · sparkline · variant (card | plain) · loading — row: items · minWidth · loading · variant"
      note="The delta is green or red by which way is good. The sparkline draws the last values under the figure."
    >
      <div class="kpi-samples">
        <CoreKpiRow :items="kpis" />
        <CoreKpiRow
          :items="kpis.slice(0, 3)"
          loading
        />
        <CoreCard
          title="This week"
          subtitle="Plain tiles inside a card"
        >
          <CoreKpiRow
            :items="kpis.slice(0, 3)"
            variant="plain"
            :min-width="160"
          />
        </CoreCard>
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="CoreSparkline"
      api="values ((number | null)[]) · tone · area · height · label"
      note="A small SVG line with no axes. A null leaves a gap; the last value is marked."
    >
      <div class="sparkline-sample">
        <CoreSparkline
          :values="[12, 18, 9, 22, 30, 26, 34]"
          label="Orders, last 7 days"
        />
      </div>
      <div class="sparkline-sample">
        <CoreSparkline
          :values="[40, 32, null, 28, 20, 14]"
          tone="success"
          area
        />
      </div>
      <div class="sparkline-sample">
        <CoreSparkline
          :values="[5, 6, 9, 14, 22]"
          tone="danger"
          area
          :height="48"
        />
      </div>
    </CatalogBlock>

    <CatalogBlock
      name="CoreBarChart"
      api="categories · series ({ key, name, data, color? }[]) · comparison · stacked · horizontal · referenceLines ({ value, label, tone }[]) · min · max · formatter · height · hideLegend → select ({ index, category, series })"
      note="Click a legend entry to hide its series; click a column to select it."
    >
      <CoreCard
        title="Units per day"
        subtitle="Stacked, with the capacity"
        class="chart-sample"
      >
        <CoreBarChart
          :categories="days"
          :series="lines"
          stacked
          :reference-lines="[{ value: 700, label: 'Capacity', tone: 'danger' }]"
          :formatter="(value) => `${value} u`"
          @select="selected = $event"
        />
        <template #footer>
          {{ selected ? `${selected.series} · ${selected.category}` : 'Click a column' }}
        </template>
      </CoreCard>
      <CoreCard
        title="Units per day"
        subtitle="Against the published plan"
        class="chart-sample"
      >
        <CoreBarChart
          :categories="days"
          :series="lines.slice(0, 1)"
          :comparison="[{ key: 'published', name: 'Published plan', data: [400, 420, 450, 430, 300] }]"
        />
      </CoreCard>
      <CoreCard
        title="Hours by team"
        subtitle="Horizontal"
        class="chart-sample"
      >
        <CoreBarChart
          :categories="['Team A', 'Team B', 'Team C', 'Team D']"
          :series="[{ key: 'hours', name: 'Hours', data: [320, 280, 190, 240] }]"
          horizontal
          :reference-lines="[{ value: 260, label: 'Average' }]"
          :formatter="(value) => `${value} h`"
          :height="220"
        />
      </CoreCard>
    </CatalogBlock>

    <CatalogBlock
      name="CoreLineChart"
      api="categories · series · comparison · area · curve (straight | smooth | stepline) · bands ({ from, to, label, tone }[]) · referenceLines · markers ({ from, to?, label, tone }[]) · min · max · formatter · height · hideLegend → select"
      note="Bands shade a stretch of values; markers mark a category (today) or a stretch of them (the frozen horizon)."
    >
      <CoreCard
        title="Stock"
        subtitle="Units, with its safe range"
        class="chart-sample"
      >
        <CoreLineChart
          :categories="weeks"
          :series="[{ key: 'stock', name: 'Stock', data: stock }]"
          :comparison="[{ key: 'published', name: 'Published plan', data: publishedStock }]"
          :bands="[{ from: 300, to: 700, label: 'Safe stock' }]"
          :markers="[
            { from: 'Wk 1', to: 'Wk 3', label: 'Frozen', tone: 'neutral' },
            { from: 'Wk 5', label: 'Today', tone: 'primary' },
          ]"
          area
        />
      </CoreCard>
      <CoreCard
        title="Service level"
        subtitle="Two warehouses"
        class="chart-sample"
      >
        <CoreLineChart
          :categories="weeks"
          :series="[
            { key: 'north', name: 'North', data: [92, 94, 95, 91, 96, 97, 95, 98, 97, 99] },
            { key: 'south', name: 'South', data: [88, 90, null, 86, 89, 92, 94, 93, 95, 96] },
          ]"
          :reference-lines="[{ value: 95, label: 'Target', tone: 'success' }]"
          :min="80"
          :max="100"
          curve="smooth"
          :formatter="(value) => `${value}%`"
        />
      </CoreCard>
      <CoreCard
        title="Machines running"
        subtitle="Step line"
        class="chart-sample"
      >
        <CoreLineChart
          :categories="hours"
          :series="[{ key: 'machines', name: 'Machines', data: [2, 2, 4, 4, 6, 6, 5, 3, 3, 2] }]"
          curve="stepline"
          :height="220"
        />
      </CoreCard>
    </CatalogBlock>

    <CatalogBlock
      name="CoreDonut · CoreShareBar"
      api="segments ({ key, label, value, color? }[]) · formatter · hideLegend — donut: total · label · size — bar: height"
      note="A whole split into parts. The donut's legend hides a part on click and the total follows."
    >
      <CoreCard
        title="Hours by shift"
        class="chart-sample chart-sample--small"
      >
        <CoreDonut
          label="Hours"
          :segments="shifts"
          :formatter="(value) => `${value} h`"
        />
      </CoreCard>
      <CoreCard
        title="Orders by channel"
        class="chart-sample chart-sample--small"
      >
        <CoreShareBar :segments="channels" />
      </CoreCard>
    </CatalogBlock>

    <CatalogBlock
      name="CoreGauge"
      api="value · min · max · display · label · caption · tone · thresholds ({ from, tone }[]) · target · size"
      note="One figure against its range. The thresholds colour the arc; the target is a mark on it."
    >
      <CoreGauge
        :value="72"
        display="72%"
        label="Capacity used"
        caption="of 2,200 a week"
        :target="85"
        :thresholds="gaugeThresholds"
      />
      <CoreGauge
        :value="91"
        display="91%"
        label="Capacity used"
        :target="85"
        :thresholds="gaugeThresholds"
      />
      <CoreGauge
        :value="108"
        display="108%"
        label="Capacity used"
        caption="8% over"
        :thresholds="gaugeThresholds"
      />
    </CatalogBlock>

    <CatalogBlock
      name="CoreHeatmap"
      api="columns ({ key, label }[]) · rows ({ key, label, caption?, cells }[]) · rowHeader · scale (sequential | diverging) · tone · midpoint · min · max · formatter · showValues · selectable · v-model:selected"
      note="Diverging scales shade below the midpoint in the primary and above it in red: here, use over 100% of capacity."
      column
    >
      <CoreCard
        title="Capacity used by hour"
        subtitle="Diverging around 100%"
      >
        <CoreHeatmap
          v-model:selected="heatPicked"
          row-header="Line"
          :columns="heatColumns"
          :rows="heatRows"
          scale="diverging"
          :midpoint="100"
          :formatter="(value) => `${value}%`"
          show-values
          selectable
        />
        <template #footer>
          {{ heatPicked ? `${heatPicked.row} · ${heatPicked.column}` : 'Click a cell' }}
        </template>
      </CoreCard>
      <CoreCard
        title="Orders by weekday"
        subtitle="Sequential"
      >
        <CoreHeatmap
          row-header="Store"
          :columns="weekdays"
          :rows="storeRows"
        />
      </CoreCard>
    </CatalogBlock>

    <CatalogBlock
      name="CoreChartLegend"
      api="items ({ key, label, color, value?, dashed? }[]) · toggleable · v-model:hidden · layout (row | column)"
      note="The charts draw their own; this is for a legend shared by several charts."
    >
      <CoreChartLegend
        v-model:hidden="legendHidden"
        toggleable
        :items="legendItems"
      />
      <CoreChartLegend
        layout="column"
        :items="legendItems.map((item, index) => ({ ...item, value: ['1,240', '860', '310'][index] }))"
        class="legend-sample"
      />
    </CatalogBlock>

    <CatalogBlock
      name="CoreCard states"
      api="loading · error · empty (boolean | text) · bodyHeight · slot empty → retry"
      note="While the card has nothing to show, its body gives way to a placeholder, the error or a note."
    >
      <CoreCard
        title="Units per day"
        loading
        :body-height="180"
        class="chart-sample chart-sample--small"
      />
      <CoreCard
        title="Units per day"
        error="The solution has no table 'production'."
        :body-height="180"
        class="chart-sample chart-sample--small"
        @retry="retries += 1"
      >
        <template #footer>
          Retries: {{ retries }}
        </template>
      </CoreCard>
      <CoreCard
        title="Units per day"
        empty="No production in these dates"
        :body-height="180"
        class="chart-sample chart-sample--small"
      />
    </CatalogBlock>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import CoreCard from '@cornflow-ui/core/components/core/CoreCard.vue'
import CoreBarChart from '@cornflow-ui/core/components/core/dashboard/CoreBarChart.vue'
import CoreChartLegend from '@cornflow-ui/core/components/core/dashboard/CoreChartLegend.vue'
import CoreDonut from '@cornflow-ui/core/components/core/dashboard/CoreDonut.vue'
import CoreGauge from '@cornflow-ui/core/components/core/dashboard/CoreGauge.vue'
import CoreHeatmap, {
  type CoreHeatmapSelection,
} from '@cornflow-ui/core/components/core/dashboard/CoreHeatmap.vue'
import CoreKpiRow from '@cornflow-ui/core/components/core/dashboard/CoreKpiRow.vue'
import type { CoreKpiItem } from '@cornflow-ui/core/components/core/dashboard/CoreKpiTile.vue'
import CoreLineChart from '@cornflow-ui/core/components/core/dashboard/CoreLineChart.vue'
import CoreShareBar from '@cornflow-ui/core/components/core/dashboard/CoreShareBar.vue'
import CoreSparkline from '@cornflow-ui/core/components/core/dashboard/CoreSparkline.vue'
import type { CoreChartSelection } from '@cornflow-ui/core/components/core/dashboard/chartModel'
import CatalogBlock from '../CatalogBlock.vue'

const kpis: CoreKpiItem[] = [
  {
    label: 'Units planned',
    value: '18,420',
    delta: '+4.2%',
    deltaLabel: 'vs published plan',
    icon: 'mdi-package-variant-closed',
    sparkline: [16200, 16900, 17100, 17600, 18000, 18420],
  },
  {
    label: 'Units short',
    value: '1,240',
    delta: '-12%',
    goodWhen: 'down',
    deltaLabel: 'vs published plan',
    tone: 'danger',
    sparkline: [1800, 1650, 1700, 1400, 1240],
  },
  {
    label: 'Capacity used',
    value: '96%',
    caption: 'of 2,200 hours a week',
    delta: '+1 pt',
    goodWhen: 'none',
  },
  {
    label: 'Cost',
    value: '€ 412k',
    delta: '0%',
    deltaLabel: 'vs last run',
    sparkline: [410, 415, 408, 412, 412],
  },
]

const days = ['Mon 3', 'Tue 4', 'Wed 5', 'Thu 6', 'Fri 7']
const lines = [
  { key: 'a', name: 'Line A', data: [420, 380, 510, 460, 300] },
  { key: 'b', name: 'Line B', data: [210, 260, 190, 240, 280] },
  { key: 'c', name: 'Line C', data: [90, 120, 80, 60, 110] },
]
const selected = ref<CoreChartSelection | null>(null)

const weeks = Array.from({ length: 10 }, (_, index) => `Wk ${index + 1}`)
const stock = [640, 580, 520, 450, 380, 260, 310, 420, 520, 610]
const publishedStock = [640, 600, 560, 500, 450, 400, 380, 420, 480, 560]
const hours = Array.from({ length: 10 }, (_, index) => `${String(index + 6).padStart(2, '0')}:00`)

const shifts = [
  { key: 'morning', label: 'Morning', value: 640 },
  { key: 'afternoon', label: 'Afternoon', value: 520 },
  { key: 'night', label: 'Night', value: 210 },
  { key: 'extra', label: 'Overtime', value: 80 },
]
const channels = [
  { key: 'store', label: 'Store', value: 6400 },
  { key: 'online', label: 'Online', value: 3100 },
  { key: 'wholesale', label: 'Wholesale', value: 1200 },
]

const gaugeThresholds = [
  { from: 0, tone: 'success' as const },
  { from: 85, tone: 'warning' as const },
  { from: 100, tone: 'danger' as const },
]

const heatColumns = hours.map((hour) => ({ key: hour, label: hour }))
const heatUse = [
  [40, 62, 85, 98, 104, 112, 96, 80, 60, 35],
  [20, 35, 50, 70, 88, 92, 101, 95, 70, 40],
  [10, 15, 30, null, 45, 60, 72, 68, 50, 22],
]
const heatRows = ['Line A', 'Line B', 'Line C'].map((label, row) => ({
  key: label,
  label,
  caption: `${[120, 90, 60][row]} u/h`,
  cells: Object.fromEntries(hours.map((hour, column) => [hour, heatUse[row][column]])),
}))
const heatPicked = ref<CoreHeatmapSelection | null>(null)

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => ({ key: day, label: day }))
const storeRows = ['Store 1', 'Store 2', 'Store 3', 'Store 4'].map((label, row) => ({
  key: label,
  label,
  cells: Object.fromEntries(
    weekdays.map((day, column) => [day.key, Math.round(40 + 30 * Math.sin(row + column) + column * 12)]),
  ),
}))

const legendHidden = ref<string[]>([])
const legendItems = [
  { key: 'a', label: 'Line A', color: 'var(--chart-color-1, #326786)' },
  { key: 'b', label: 'Line B', color: 'var(--chart-color-3, #3ba780)' },
  { key: 'plan', label: 'Published plan', color: 'var(--color-text-muted)', dashed: true },
]

const retries = ref(0)
</script>

<style scoped>
.catalog-section__lead {
  margin: 0;
  color: var(--color-text-muted);
}

.kpi-samples {
  display: flex;
  flex: 1 1 100%;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
}

.sparkline-sample {
  width: 160px;
}

.chart-sample {
  flex: 1 1 420px;
}

.chart-sample--small {
  flex: 1 1 300px;
}

.legend-sample {
  width: 220px;
}
</style>
