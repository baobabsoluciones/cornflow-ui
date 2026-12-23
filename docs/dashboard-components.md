# Dashboard components

Core ships the pieces a dashboard page is built from: headline figures, charts, maps, calendars,
Gantt charts, the filters of the page and the cards that hold them. They take the page's data
(series, categories, thresholds, places, events, bars) rather than chart or map library options,
draw it in the app's colours, follow the dark mode, and look the same in every application.

In an application this guide ships with the package, at
`node_modules/@cornflow-ui/core/docs/dashboard-components.md`. Every piece is in the component
catalog (`npm run catalog` in core, sections "Dashboards", "Charts and KPIs", "Maps and filters",
"Map layers" and "Calendar and Gantt"), with its variants and states.

## The pieces

All of them live in `@cornflow-ui/core/components/core/` (`CoreCard`, `CoreStat`) and
`@cornflow-ui/core/components/core/dashboard/` (the rest).

| Piece | What it shows |
| --- | --- |
| `CoreKpiRow`, `CoreKpiTile` | Headline figures with their delta against a comparison, their trend and a sparkline |
| `CoreStat`, `CoreStatusBanner` | A figure and its label; the verdict of the page with the figures behind it |
| `CoreBarChart` | Values by category as columns or bars, side by side or stacked, with reference lines |
| `CoreLineChart` | Values along the categories as lines or areas, with bands, reference lines and markers |
| `CoreDonut`, `CoreShareBar` | A whole split into parts, as a ring or as one bar |
| `CoreGauge` | One figure against its range, coloured by thresholds, with a target |
| `CoreHeatmap` | A value per row and column, shaded by size, on one scale or around a midpoint |
| `CoreSparkline` | The trend of a figure in a small line with no axes |
| `CoreFigureGrid` | A table of figures by row and column, with a detail for the one picked |
| `CoreMap` | A map of layers: places, routes, areas coloured by a figure and heat, with one item picked and its detail |
| `CoreMapPoints`, `CoreMapRoutes`, `CoreMapAreas`, `CoreMapHeat` | The layers of a map |
| `CoreCalendar` | What happens on which day, by month or by week |
| `CoreGantt` | Rows on a timeline with their bars: jobs by machine, trips by vehicle, shifts by person |
| `CoreDatePicker`, `CoreCalendarMonth` | A field to pick a day or a period; the month calendar it opens |
| `CoreFilterBar`, `useDashboardFilters` | The filters of the page, declared as data, with their defaults, the rows they leave and the URL |
| `CoreRangeFilter`, `CoreRangeSlider` | The stretch of an ordered scale the page shows |
| `CoreCard` | The block around a chart or a table, with its loading, error and empty states |
| `CoreChartLegend` | A legend shared by several charts |
| `CoreChart`, `useChartTheme` | Any other ApexCharts chart, in the colours of the others |

## A page

A dashboard page of the application (`dashboardPages` or `instanceDashboardPages` in
`src/app/config.ts`) reads its tables, works out its figures, and hands them to the pieces:

```vue
<template>
  <CoreKpiRow :items="kpis" :loading="loading" />

  <CoreCard
    title="Units per day"
    subtitle="By line"
    :loading="loading"
    :error="error"
    :empty="!days.length"
    @retry="load"
  >
    <CoreBarChart
      :categories="days"
      :series="unitsByLine"
      :comparison="publishedUnits"
      :reference-lines="[{ value: capacity, label: 'Capacity', tone: 'danger' }]"
      :formatter="(value) => `${formatNumber(value)} u`"
      stacked
      @select="openDay"
    />
  </CoreCard>
</template>

<script setup lang="ts">
import CoreCard from '@cornflow-ui/core/components/core/CoreCard.vue'
import CoreBarChart from '@cornflow-ui/core/components/core/dashboard/CoreBarChart.vue'
import CoreKpiRow from '@cornflow-ui/core/components/core/dashboard/CoreKpiRow.vue'
// …
</script>
```

The page decides what each figure means and how it reads; the pieces decide how it looks.

## The data

The charts share their types, in `components/core/dashboard/chartModel.ts`:

| Type | Shape | Used for |
| --- | --- | --- |
| `CoreChartSeries` | `{ key, name, data: (number \| null)[], color? }` | One value per category; `null` leaves a gap |
| `CoreChartReferenceLine` | `{ value, label?, tone? }` | A target, a capacity, an average |
| `CoreChartBand` | `{ from, to, label?, tone? }` | A stretch of values: the safe stock between its minimum and maximum |
| `CoreChartMarker` | `{ from, to?, label?, tone? }` | A category (today), or a stretch of them (the frozen horizon) |
| `CoreChartSelection` | `{ index, category, series }` | What a click on a chart gives with `select` |

`tone` is one of the design tones (`neutral`, `primary`, `info`, `success`, `warning`,
`danger`), so a threshold reads the same in every chart and in the rest of the app.

## Filters

A page declares its filters once, as data (`CoreFilterField[]`, in
`components/core/dashboard/filterModel.ts`), and `useDashboardFilters` keeps their values:

```ts
const fields: CoreFilterField[] = [
  { key: 'line', label: 'Line', type: 'select', options: lineOptions },
  { key: 'products', label: 'Products', type: 'multi', options: productOptions },
  { key: 'horizon', label: 'Horizon', type: 'dateRange', min: firstDay, max: lastDay },
  { key: 'unit', label: 'Show', type: 'segmented', options: [{ value: 'u', label: 'Units' }, { value: 'h', label: 'Hours' }] },
  { key: 'q', label: 'Search', type: 'search' },
]
const defaults = { horizon: { from: firstDay, to: null } }
const { filters, filterRows } = useDashboardFilters(fields, { defaults, syncWithUrl: true })
const rows = computed(() => filterRows(allRows.value))
```

```vue
<CoreFilterBar v-model="filters" :fields="fields" :defaults="defaults" sticky />
```

| Type | Value | Filters nothing at |
| --- | --- | --- |
| `select` | one option's `value` | `null` ("All") |
| `multi` | the values ticked, in the order of the options | `[]` |
| `dateRange` | `{ from, to }`, days as `YYYY-MM-DD`; `presets` offer ready-made ranges | `{ from: null, to: null }` |
| `segmented` | one option's `value`, always one | its first option |
| `search` | the text typed, once the user stops typing | `''` |

- "Reset" shows while a filter differs from `defaults` and takes every filter back to them.
- `filterRows` and `matches` filter rows held in the browser: each filter compares the row's
  property named as its `key`, or what its `accessor(row)` returns. A search looks in every value
  of the row. A `segmented` filter usually switches a view (units or hours) and filters rows only
  when it has an `accessor`; its `allValue` leaves every row.
- With `syncWithUrl`, the filters that differ from their defaults are query parameters of the
  page, so a filtered view can be reloaded or shared; `syncWithUrl: 'f_'` puts them under `f_<key>`.
- Until the user changes a filter, the filters follow the URL the page was opened with and the
  `defaults`, read again when the fields or the defaults change. Options that come from the API
  after the page opens still take the values in the URL, and the URL only changes when the user
  changes a filter.
- A page that filters on the server reads `filters` and asks its backend; the bar is the same.

## Maps

`CoreMap` is a map made of layers. Its simplest form takes `points`
(`{ id, lat, lng, label?, detail?, tone?, color?, size?, icon? }`) and `routes`
(`{ id, path: [lat, lng][], label?, tone?, color?, dashed? }`):

```vue
<CoreMap v-model:selected="depot" :points="depots" :routes="routes" :legend="legend" :height="420">
  <template #detail="{ point }">
    <CoreDescriptionList :items="detailOf(point)" />
  </template>
</CoreMap>
```

A richer map puts layers inside. They are drawn from the bottom up as areas, heat, routes and
points, whatever their order, and each one is optional:

```vue
<CoreMap
  v-model:selected="picked"
  :base-maps="[CORE_MAP_TILES.light, CORE_MAP_TILES.satellite]"
  :controls="['layers', 'fullscreen', 'area']"
  @select-area="filterByArea"
>
  <CoreMapAreas label="Zones" :geojson="zones" :values="demandByZone" scale-label="Demand" />
  <CoreMapHeat label="Orders" :points="orders" :visible="false" />
  <CoreMapRoutes label="Trips" :routes="trips" arrows />
  <CoreMapPoints label="Clients" name="clients" :points="clients" cluster />
  <CoreMapPoints label="Depots" name="depots" :points="depots" labels />
  <template #detail="{ point, route, area }">…</template>
</CoreMap>
```

| Layer | What it draws |
| --- | --- |
| `CoreMapPoints` | Circles, or pins with an `icon` (`mdi-…`); `labels` keeps their names written beside them; `cluster` gathers close points in a bubble with how many they are, until `cluster-until` zoom |
| `CoreMapRoutes` | Lines; `arrows` shows which way they go, `animated` makes dashes flow along them; a route with `progress` (0–1) draws the part travelled and the vehicle where it is (`icon`) |
| `CoreMapAreas` | Polygons, circles of a `radius` in metres around a `center`, or the regions of a GeoJSON (`geojson`, with `id-key`, `label-key` and `values` by id or `value-key`); with figures they are coloured on a scale shown in the legend, around `midpoint` when it has one |
| `CoreMapHeat` | Where points gather (`{ lat, lng, weight? }`), from the primary to the danger tone; `radius`, `blur` and `max` shape it |

- Every layer takes a `label`, its name in the layer switch, and `visible`, whether it starts
  shown.
- A click picks an item of any layer (`v-model:selected`); a second click or Escape lets it go.
  The pick is the item's id, or `{ layer, id }` when its layer has a `name`. Layers whose ids can
  repeat, because they come from different tables (client 1 and depot 1), need a `name` each: with
  bare ids, picking one picks every item with that id. The `detail` slot opens over the map for
  it, with `{ point, route, area, item, kind }`. Share the pick with a table or a chart beside the
  map, so they move together.
- The tools on the left zoom and show everything. `controls` adds the layer switch (`layers`:
  base maps and the named layers), `fullscreen`, and `area`: the user drags a rectangle and
  `select-area` gives its bounds and the ids of the points and areas inside (`null` when cleared),
  to filter the rest of the page; `items` gives them with the `name` of their layer.
- The view fits what the shown layers draw whenever their data changes. With nothing drawn it
  shows `bounds` (`[[south, west], [north, east]]`), or the whole world. `focus(selection)`, through
  a template ref, centres it on one item (an id, or `{ layer, id }`).
- `base-maps` lists the tile servers to choose from; `CORE_MAP_TILES` has streets, light, dark and
  satellite ready. `tiles` sets the one server when there is no choice. Each server has its terms
  of use: keep its credit and stay within its limits. In dark mode light tiles are darkened and
  dark or satellite ones are left as they are.
- The legend in the corner holds `legend` (entries as `CoreChartLegend` takes them), the colour
  scales of the layers and the `legend` slot.
- The wheel scrolls the page; `scroll-zoom` lets it zoom the map instead.
- The hover texts are written as text, so a label never runs as HTML.

### A layer of your own

A layer is a component inside `CoreMap`. `useMapLayer` (from
`@cornflow-ui/core/components/core/dashboard/mapModel`) joins it to the map: it gives a Leaflet
layer group that is on the map while the layer is shown, and takes what the map asks of it (the
places to fit, the item with an id, the items inside an area, and how it shows in the switch and
the legend):

```ts
const props = defineProps<{ stops: Stop[]; label?: string }>()
const { context, group } = useMapLayer(
  'stops',
  {
    view: () => ({ label: props.label }),
    places: () => props.stops.map((stop) => [stop.lat, stop.lng]),
  },
  () => true,
)
watch(
  [() => props.stops, context.palette],
  () => {
    group.clearLayers()
    for (const stop of props.stops) L.marker([stop.lat, stop.lng]).addTo(group)
  },
  { immediate: true },
)
```

`useCoreMap()` gives the same map without joining it, and the `ready` event or `getMap()` give
the Leaflet map itself, for anything the layers do not cover.

## Days and periods

`CoreDatePicker` is a field that opens a month calendar. Its `v-model` is a day (`YYYY-MM-DD`),
or with `range` a period (`{ from, to }`), picked with two clicks in either order:

```vue
<CoreDatePicker v-model="day" clearable :max="horizonEnd" />
<CoreDatePicker v-model="period" range :presets="[{ label: 'Last 7 days', value: { from, to } }]" />
```

- `min`, `max` and `disabled-day` (a function of the day) leave days out; `marks` puts a dot of a
  tone under a day (`{ '2026-03-05': 'danger' }`).
- `CoreCalendarMonth` is the calendar on its own, to place in a panel: `v-model:month`
  (`YYYY-MM`), `selected` or `range`, `marks`, and `pick` with the day clicked. The arrows move
  by day and week, Home and End to the ends of the week, Page Up and Page Down by month.

A day given as `YYYY-MM-DD` is that day in the browser's time zone, not UTC midnight, in every
piece of this section.

## Calendar

`CoreCalendar` shows `events` by month or by week (`v-model:view`); `v-model:date` is a day of the
period shown, moved by its arrows and "Today":

```vue
<CoreCalendar v-model:date="day" v-model:selected="event" :events="events" @pick-day="openDay" />
```

```ts
const events: CoreCalendarEvent[] = [
  { id: 1, title: 'Oven service', start: '2026-03-11T09:00', end: '2026-03-11T12:00', tone: 'danger' },
  { id: 2, title: 'Supplier audit', start: '2026-03-10', end: '2026-03-12', tone: 'info' },
]
```

- `start` and `end` are a day (the end day included) or a moment (ISO text, Date or epoch ms, the
  end excluded). Events of whole days, and events over more than one day, are bars across their
  days; the rest show at their time.
- By month, a day holds `max-lanes` events and then "+n more", which opens its week. A click on a
  day number gives `pick-day`.
- By week, whole days go in a band on top and the rest on the hours from `day-start` to
  `day-end`; events at the same time share the width.
- The `event` slot draws the content of each event.

## Gantt

`CoreGantt` lays `rows` on a timeline and draws their `bars`:

```vue
<CoreGantt
  rows-title="Machine"
  :rows="machines"
  :bars="jobs"
  :markers="[{ at: cutOff, label: 'Cut-off', tone: 'warning' }]"
  :ranges="[{ from: stopFrom, to: stopTo, label: 'Planned stop' }]"
  v-model:selected="job"
/>
```

```ts
const machines: CoreGanttRow[] = [{ id: 'press-1', label: 'Press 1', caption: '450 t', group: 'Forming' }]
const jobs: CoreGanttBar[] = [
  { id: 'j1', row: 'press-1', start: '2026-03-11T06:00', end: '2026-03-11T15:00', label: 'Brackets',
    progress: 60, segments: [{ start: '2026-03-11T06:00', end: '2026-03-11T07:00' }] },
]
```

- The window is `start` to `end`, or the span of the bars. The scale (`hour`, `day`, `week`,
  `month`) follows the window; `v-model:scale` fixes it and `scales` shows a switch between those
  given. With few columns they widen to fill the width.
- A timeline draws at most 5000 columns. A scale that would need more for the window (hours over
  about 200 days) is not offered in the switch, and one asked for with `v-model:scale` gives way
  to the next coarser scale that fits, so every bar stays in the window.
- Bars that overlap in a row sit one under the other. `progress` fills the bar up to it;
  `segments` mark parts inside it (hatched, or in their own tone): a set-up, a stop on the way;
  `warning` puts a sign on the bar and is read after its label.
- `points` are moments in a row (`{ id, row, at, label?, icon?, tone? }`), `markers` vertical
  lines and `ranges` shaded spans across every row. The line of now shows while now is in the
  window, and the Gantt opens scrolled to it.
- Rows with a `group` gather under a header that folds them and shows the span of their bars.
  Only the rows in view are drawn, so a Gantt of hundreds of rows scrolls smoothly.
- A click on a bar gives `v-model:selected` and `select`; on a point, `select-point`. The `row`
  and `bar` slots draw a row's label and a bar's content; `scrollToTime(time)`, through a template
  ref, brings a moment into view.

## Comparing with another plan

`CoreBarChart` and `CoreLineChart` take a `comparison`: series drawn as a dashed line, in grey
unless they bring their own colour, to read the plan on screen against another one (the
published plan, the previous run). `CoreKpiTile` shows the same comparison as a `delta`:

```ts
{ label: 'Units short', value: '1,240', delta: '-12%', goodWhen: 'down', deltaLabel: 'vs published plan' }
```

`goodWhen` says which way is good, so the delta is green or red; `none` leaves it grey.

## Numbers

Values and deltas of the tiles come already formatted (`value: '96%'`). The charts take a
`formatter` for their axes, tooltips and legends; without one, they write numbers in the app's
language with up to two decimals (`formatChartNumber`).

A chart draws again, with its animation, only when what it shows changes. Props written inline,
arrays or a `formatter` like the one above, give new objects on every render of the page with the
same content: the chart stays as it is and only takes the new functions.

## Colours and dark mode

The series take `--chart-color-1` to `--chart-color-6` from the application's variables, in
order; thresholds and bands take the tone colours. In dark mode the series colours are lightened,
as the primary is, so they read on the dark surfaces. A series or a part can bring its own
`color`.

## States

`CoreCard` gives way to the state of what it holds, first match wins: `loading` (a placeholder of
`body-height` px), `error` (the message, with "Try again" when the page listens to `retry`) and
`empty` (a note, with the text given or a default one; the `empty` slot replaces it). The tiles
take `loading` too.

## A chart the pieces do not cover

`CoreChart` draws any ApexCharts chart and keeps the functions of its options (formatters, events)
when they change. It draws the chart again when the content of the options changes, a function
counting by its code; the same content in new objects only hands the chart their functions. Start its options from `useChartTheme`, so it shares the font, colours and
dark mode of the others:

```ts
const root = ref<HTMLElement | null>(null)
const { palette, baseOptions } = useChartTheme(root)
const options = computed(() => ({ ...baseOptions.value, colors: palette.value.series }))
```

`apexcharts` and `vue3-apexcharts` are dependencies of core: an application does not declare
them to use these pieces.
