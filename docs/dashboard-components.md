# Dashboard components

Core ships the pieces a dashboard page is built from: headline figures, charts and the cards that
hold them. They take the numbers of the page (series, categories, thresholds) rather than chart
library options, draw them in the app's colours, follow the dark mode, and look the same in every
application.

In an application this guide ships with the package, at
`node_modules/@cornflow-ui/core/docs/dashboard-components.md`. Every piece is in the component
catalog (`npm run catalog` in core, sections "Dashboards" and "Charts and KPIs"), with its
variants and states.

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
