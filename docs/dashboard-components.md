# Dashboard components

Core ships the pieces a dashboard page is built from: headline figures, charts, maps, the filters
of the page and the cards that hold them. They take the page's data (series, categories,
thresholds, places) rather than chart or map library options, draw it in the app's colours, follow
the dark mode, and look the same in every application.

In an application this guide ships with the package, at
`node_modules/@cornflow-ui/core/docs/dashboard-components.md`. Every piece is in the component
catalog (`npm run catalog` in core, sections "Dashboards", "Charts and KPIs" and "Maps and
filters"), with its variants and states.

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
| `CoreMap` | Places and routes on a map, one of them picked, with its detail |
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

`CoreMap` draws places (`points`: `{ id, lat, lng, label?, detail?, tone?, color?, size? }`) and
`routes` (`{ id, path: [lat, lng][], label?, tone?, color?, dashed? }`) on OpenStreetMap tiles:

```vue
<CoreMap v-model:selected="depot" :points="depots" :routes="routes" :legend="legend" :height="420">
  <template #detail="{ point }">
    <CoreDescriptionList :items="detailOf(point)" />
  </template>
</CoreMap>
```

- A click picks a point or a route (`v-model:selected`, its id); a second click or Escape lets it
  go. The `detail` slot opens over the map for the item picked. Share the pick with a table or a
  chart beside the map, so they move together.
- The view fits what is drawn whenever it changes. With nothing drawn it shows `bounds`
  (`[[south, west], [north, east]]`), or the whole world. `focus(id)`, through a template ref,
  centres it on one item.
- The wheel scrolls the page; `scroll-zoom` lets it zoom the map instead.
- `tiles` takes another tile server (`{ url, attribution, maxZoom }`), as the terms of use of the
  application ask. In dark mode the tiles are darkened.
- The hover texts are written as text, so a label never runs as HTML.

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
