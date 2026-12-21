# Create-execution flows

The "create execution" screen (route `project-execution`) is a **flow**. Core ships one, and an
application can give the whole app, or one DAG, a flow of its own without touching core.

| Flow | What the user sees | How to get it |
| --- | --- | --- |
| **Core's page** (default) | The data (what was understood from the files, then its tables to review and edit) and the launch (name, data checks, parameters, what is still missing, Resolve), on one page (see [Core's page](#cores-page)). | Nothing to set |
| **The app's own** | Whatever the application needs, on every DAG. | `core.parameters.createExecution.component` |
| **A DAG's own** | Whatever that DAG needs; the other DAGs keep theirs. | `core.schemaOverrides.<dag>.parameters.createExecution.component` |

A flow built on `useExecutionDraft` and core's blocks makes the same calls to the backend, with
the same states and configuration flags, as core's page. A flow can also leave the draft aside and
create its executions through a backend of its own (see
[A flow that talks to its own backend](#a-flow-that-talks-to-its-own-backend)).

In an application this guide ships with the package, at
`node_modules/@cornflow-ui/core/docs/create-execution-flows.md`.

## Core's page

Files are read as soon as they are dropped or picked; there is no "Load" button. The page is made
of three pieces, which are also blocks for an app's own flow:

- **Data** (`DataStep`). It lists what was understood, one line per source (a sheet of a workbook,
  a CSV file, a JSON file) with the table it became and its rows, and what needs the user:
  - a sheet or file that has the name of no table, with the table whose columns it matches best:
    one click uses it as that table, another table can be picked, or it is left out;
  - a table that came from two or more sources. They are never merged without saying so: the user
    picks "Join the rows" (the default) or one of the sources; for a table of settings, one source
    or "Combine", where the later file wins;
  - a table the schema requires (`required` of the instance schema) and no file brought. The step
    stays open, with a drop zone, until a file brings it. A table that is not required is listed
    as optional and stops nothing;
  - what is not a table, listed as left out;
  - a file that could not be read, with the reason. The other files are kept; the file has to be
    removed or replaced;
  - data that does not follow the schema, with what is wrong and where.
- **Review** (`ReviewStep`). The tables, to look at and edit. Optional.
- **Launch panel** (`LaunchPanel`). Name, checks, parameters, what is missing, Resolve.

Data that matches the tables, with no table repeated, needs nothing from the user: the page goes
to the review, moves the focus to its heading and says what was read ("17 tables, 714 rows read")
in a polite live region. With several files, tables of different files are put together.

Before any file, the whole left side is the drop zone, with the prompt and "Browse" in its middle.
"Browse" is the only thing that opens the file dialog.

"Change the files", under the review, shows the data again: every source with its table, its rows
and a button to take its file out, "Browse", "Start over" (which clears the files and the data
after a confirmation) and "Back to review". Files dropped or picked once there is data are added
to the ones there are; a file with the same name takes its place. Files can also be dropped on the
review: the area says it takes them, and the page stays on the review unless something needs the
user. Where the data comes from the database, or the files go to an ETL, the data step asks
for the load filters and the data is brought with "Get data" / "Load data", as before.

The unfinished execution is saved in the browser as the user works (`useDraftAutosave`) and offered
when the page opens again. A draft is deleted when its execution is launched, when the user says
to leave without saving, on sign-out, and `EXECUTION_DRAFT_MAX_AGE_DAYS` (7) after it was saved.

### One page

On the left, the data while something needs the user and the review otherwise; on the right, the
launch panel, which folds.

### The review: groups and views of the tables

The review opens on an **overview**: how many tables and rows were read, and the tables by group,
each with its size. On its left, the list of the tables in their groups, with a search; in a narrow
place the list folds into a button above the data. Names of tables, columns and settings come from
the schema's `title`, in the language of the screen and in sentence case ("EMPLOYEES" reads
"Employees"); without a title, from the key in words (`min_rest` reads "Min rest").

A table opens in the view that suits it:

| View | When | What it shows |
| --- | --- | --- |
| **Settings list** | A table of one record (`type: "object"`) with up to 8 keys, or any table of one record that declares `view: "form"` | One setting per line: its name (`title`), what it does (`description`) and its value, with its unit (`unit`). A changed setting says so with an icon and a text, shows the uploaded value and can go back to it. |
| **Compact table** | A table of one record with more than 8 keys and no `view` | The same settings as a dense table: Setting, Value, What it does. |
| **Heatmap** | A table of rows that declares `view: { "type": "heatmap", "rows": …, "columns": …, "value": … }` | A grid with a cell per value of `rows` and of `columns`, tinted by `value` (from the surface colour to the primary one) with the number in it. Read only. The arrow keys move between the cells and each cell is read with its row, column and value; the text of a cell is dark or light as its tint needs to meet WCAG AA. |
| **Table** | Everything else, and `view: "table"` | The editable table. |

Any other view has "See it as a table", and the table "See it as a settings list" / "See it as a
heatmap" to go back. A value is edited in the settings list or in the table, never in the heatmap;
either way it is the same pending change, applied from the review of the changes or when
launching, which leaves the data checks out of date.

The keywords, on a table of the instance schema (`properties.<table>`):

| Keyword | Value | What it does |
| --- | --- | --- |
| `group` | A text, or an object by language (`{ "en": "People", "es": "Personas" }`) | The group the table is listed under. Groups show in the order they first appear; tables without one go last, under "Other tables". A schema with no groups gives one list with no headings. |
| `view` | `"form"`, `"table"`, or `{ "type": "heatmap", "rows": "<column>", "columns": "<column>", "value": "<column>" }` | The view the table opens in (see above). |
| `title`, `description` | A text, or an object by language | The name of the table, and the line under it when it is open. On a property of a table of one record: the name of the setting and what it does. |
| `unit` | A text, or an object by language, on a property of a table of one record | Shown after the value of the setting ("weeks"). |

A hint that cannot be used never shows an error: the table is shown as a table, and the browser
console says why once. That happens with a `view` that is not one of the above, `"form"` on a table
of rows, a heatmap on a table of one record, and a heatmap whose table lacks one of the declared
columns, has a value that is not a number, has two rows for the same cell, or would have more than
2,000 cells (`HEATMAP_MAX_CELLS`).

An application sets the group and the view of a table in its configuration, and that wins over the
schema, key by key:

```ts
core: {
  parameters: {
    createExecution: {
      tables: {
        demand: { group: 'Demand', view: { type: 'heatmap', rows: 'day', columns: 'hour', value: 'demand' } },
        penalties: { view: 'table' },
      },
    },
  },
},
```

For one DAG, set it in `core.schemaOverrides.<dag>.parameters.createExecution.tables`. The rules
are in `src/utils/tablePresentation.ts` and `src/composables/create-execution/reviewTables.ts`.

A table with tens of thousands of rows scrolls without holding the page: only the rows in the
window are drawn.

## Picking a flow

The flow on screen is the one of the active DAG, resolved in this order:

1. The DAG's own: `createExecution.component` in its entry of `core.schemaOverrides`.
2. The app's own: `createExecution.component` in `core.parameters`.
3. Core's page.

In the application's `src/app/config.ts`:

```ts
core: {
  parameters: {
    createExecution: {
      // The app's own flow, for every DAG without one of its own; null for core's page.
      component: null,
      // How the execution is named when its data is loaded (optional, see below).
      proposeName: null,
      // Group and view of a table of the data in the review (optional, see above).
      tables: {},
    },
  },
  schemaOverrides: {
    dag_b: {
      parameters: {
        // dag_b's own flow; the other keys of createExecution come from core.parameters.
        createExecution: { component: () => import('@/app/views/DagBLauncherView.vue') },
      },
    },
  },
},
```

- `component` is a lazy import of the flow's view. Anything else is ignored with a console
  warning, and the DAG gets the next flow in the order above.
- `core.parameters` has to declare `createExecution` for a DAG to set it (see "Settings per DAG"
  in the README). A DAG's `createExecution` merges into the app's key by key: a DAG that only
  sets `component` keeps the app's `proposeName`.
- Switching DAG mounts the flow of the new DAG, even when both use the same one. Within a DAG, the
  flow is kept while the user visits other views and comes back to it, with its draft.

## Building an application's own flow

Everything lives in the application's `src/app`; nothing in core is copied or edited.

1. Create the view, e.g. `src/app/views/MyCreateExecutionView.vue`.
2. In it, call `useExecutionDraft()` once and compose the blocks you need around it.
3. Point `createExecution.component` at it, in `core.parameters` or in the entry of its DAG.
4. Add the texts you introduce to `src/app/plugins/locales/<lang>.ts`.

A minimal flow that reuses core's blocks with a layout of its own:

```vue
<template>
  <div class="view-container my-create-execution">
    <CoreTitleView icon="mdi-play-circle-outline" :title="$t('createExecution.title')" />
    <ExecutionDataCard :draft="draft" />
    <LaunchPanel :draft="draft" @view="goToResults" @history="router.push('/history-execution')" />
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import CoreTitleView from '@cornflow-ui/core/components/core/CoreTitleView.vue'
import ExecutionDataCard from '@cornflow-ui/core/components/create-execution/ExecutionDataCard.vue'
import LaunchPanel from '@cornflow-ui/core/components/create-execution/LaunchPanel.vue'
import { useExecutionDraft } from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'

const draft = useExecutionDraft()
const router = useRouter()

function goToResults() {
  // e.g. select draft.launch.executionId and open the app's results view
}
</script>
```

A flow that does not use the blocks at all only needs the draft: show `draft.missing`, call
`draft.load()`, `draft.runChecks()`, `draft.launchExecution()`… and render it as you like.

### A flow that talks to its own backend

A flow whose instance is not built in the browser (the backend builds it, or creates several
executions from one request) leaves the draft aside and calls the endpoints of the app's backend
with `client` (`isExternal: true` sends the call to `/external`). Once the backend has created the
execution, the flow loads it with `store.fetchLoadedExecution(id)`, which reads it from the
endpoints the backend declares for the DAG (see "Execution endpoints" in the README), so the
history, the results and the download show it like any other.

```vue
<template>
  <div class="view-container my-launcher">
    <CoreTitleView icon="mdi-play-circle-outline" :title="$t('myLauncher.title')" />
    <CoreTextField v-model="name" :placeholder="$t('myLauncher.name')" />
    <CoreButton :text="$t('myLauncher.launch')" :loading="launching" @click="launch" />
    <CoreAlert v-if="error" tone="danger" :message="error" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import client from '@cornflow-ui/core/api/Api'
import CoreAlert from '@cornflow-ui/core/components/core/CoreAlert.vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreTextField from '@cornflow-ui/core/components/core/CoreTextField.vue'
import CoreTitleView from '@cornflow-ui/core/components/core/CoreTitleView.vue'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'

const store = useGeneralStore()
const router = useRouter()
const name = ref('')
const launching = ref(false)
const error = ref<string | null>(null)

async function launch() {
  launching.value = true
  error.value = null
  const response = await client.post('/my-launches/', { name: name.value }, {}, true)
  launching.value = false
  if (response.status !== 201) {
    error.value = response.content?.message ?? null
    return
  }
  await store.fetchLoadedExecution(response.content.id)
  router.push('/history-execution')
}
</script>
```

### Rules

- **A flow that builds the instance in the browser talks to the backend through the draft.**
  Loading, checks, the ETL review sync and the launch are in `useExecutionDraft`; such a flow that
  calls the repositories itself loses the ETL, the load filters, the checks config and the
  uploaded-solution path. A flow whose backend builds the executions calls that backend instead
  (see above).
- **Use the `Core*` components** (`src/components/core/`, see the catalog: `npm run catalog`) and
  the design tokens (`--color-*`, `--spacing`, `--radius-*`…), not Vuetify or fixed colours, so the
  flow follows the app's palette.
- **Leaving with progress.** Core's flows ask before leaving (`onBeforeRouteLeave`) and offer to keep
  a draft; an own flow decides what to do with `draft.hasProgress`, `draft.saveDraft()`,
  `draft.readDraft()` and `draft.resumeDraft()`, or, without the draft, with its own state.

## `useExecutionDraft`

`src/composables/create-execution/useExecutionDraft.ts`. Call it inside `setup`; it returns a
reactive object (read `draft.isLoaded`, not `draft.isLoaded.value`).

### State

| Field | What it is |
| --- | --- |
| `execution` | `{ instance, config, name, description }`: what will be created. `config` holds every parameter, `solver` and the load filters with `inConfig`. |
| `filters` | Values of the load filters, by key: what the ETL gets. |
| `files` | Files picked and not loaded yet (or the ones the data came from). |
| `loadStatus` | `'empty' \| 'loading' \| 'loaded' \| 'error'` |
| `loadErrors` | Schema errors of the last load, grouped by table in plain words (`{ count, groups: [{ title, items }] }`); `rawLoadErrors` keeps the Ajv errors for the "download all" file. |
| `loadWarning` | Non-blocking message of the ETL. |
| `fromExecution` | Name of the execution the data was copied from (relaunch), or null. |
| `nameProposed` | The name was proposed, not typed. |
| `fromDataKeys` | Parameters whose value was read from the loaded data. |
| `checks` | `{ status, results, checkedAt }`; `status` is `'none' \| 'running' \| 'ok' \| 'warnings' \| 'errors' \| 'stale'`, `results` one entry per check table that found rows, errors first (`{ key, title, description, kind: 'error' \| 'warning', columns: { key, title }[], records }`). |
| `launch` | `{ running, step, executionId, error }`; `step` is `'sync' \| 'execution' \| 'solution'` while it runs; `error` says why the last launch failed, in the backend's words (e.g. the orchestrator is down), until the next attempt. |
| `step` | `'data' \| 'review' \| 'launch'`: the piece of core's page on screen. |
| `reading` | What was understood from the files read in the browser, or null: `{ sources, missing, conflicts, unreadable }`. Each source says its file, its name, its rows, its columns and its `status` (`'matched' \| 'matched-by-user' \| 'unmatched' \| 'left-out'`), with the `table` it became or the `suggestion` for it. |
| `solution` | Developer mode: `{ enabled, file, data, errors }` of the solution to upload instead of solving. |

### What the configuration offers

| Field | What it says |
| --- | --- |
| `dataSourceMode` | `'files'` (the files are read, or sent to the ETL), `'database'` (the ETL brings the data; files replace the tables with the same name), `'database-filtered'` (the same, after the load filters). |
| `loadFilterFields` | The load filters of the active DAG's ETL (`GET /external/frontend-config/`), asked before loading. |
| `parameterFields` | The parameters the user sets (every config field but the ones a load filter fills with `inConfig`). Empty when `configFieldsConfig.showConfigFieldsStep` is false. |
| `showSolver`, `solvers`, `defaultSolver` | The solver is asked only with `solverConfig.showSolverStep` and more than one solver. |
| `developerMode`, `blockOnCheckErrors`, `hasChecks`, `acceptedExtensions` | `isDeveloperMode`, `enableBlockAdvanceOnCheckErrors`, whether the DAG has instance checks, and the file extensions the data loads from. |

### Derived

| Field | What it says |
| --- | --- |
| `isLoaded`, `canLoad` | There is data; it can be (re)loaded now. |
| `filtersChanged`, `missingRequiredFilters`, `filesChanged` | The load filters changed since the data was brought; required filters still empty; files picked that are not in the data. |
| `pendingChangesCount` | Table edits not applied yet. |
| `missing` | What stops the launch, in order, each with the place it points to: `{ key, text, target }`, `target` being `'data' \| 'checks' \| 'name' \| 'param:<key>'`. |
| `canLaunch` | Nothing missing, not launching, and a solution file when uploading one. |
| `isLaunched`, `launchedExecution`, `launchedRunning` | The created execution as the store follows it (its state updates every few seconds). |
| `hasProgress` | Something would be lost by leaving. |
| `readsFilesAtOnce` | Files are read in the browser as they come (`readFiles`), not sent to an ETL. |
| `dataSize` | `{ tables, rows }` of the data loaded. |
| `readingBlockerCount` | How many things of `reading` keep the files from being data: unreadable files, sources without a table and required tables missing. |

### Actions

| Action | What it does |
| --- | --- |
| `addFiles(files)`, `removeFile(index)` | Pick and drop files, without reading them (`load()` does). |
| `readFiles(files?, { replace })` | Take the files and read them at once: added to the current ones (a file with the same name replaces it) or, with `replace`, instead of them. Without files, reads the current ones again. Goes to the review when nothing needs the user. |
| `removeFileAndRead(name)` | Drop a file and read the rest again. |
| `matchSource(id, table \| null)`, `undoSourceChoice(id)` | Use a source as a table, or leave it out (`null`); take that back. |
| `chooseTableSource(table, choice)` | For a table with several sources: `'join'`, or the id of the source to use. |
| `goToStep(step)` | Show a step; the review and the launch need data. |
| `setFilter(key, value)` | Set a load filter (and, with `inConfig`, that key of `execution.config`). |
| `load()` | Bring the data in: the picked files (read in the browser, or sent to the ETL with the load filters), or the database when there are none. Proposes a name and takes the parameter values the data has. |
| `setInstance(instance)`, `setDataErrors(html)` | The review replaced the data / found schema errors in an edit; the checks become out of date. |
| `registerPendingChangesApplier(fn)`, `applyPendingChanges()` | Whatever shows the tables registers how to apply the pending edits; checks and launch apply them first. |
| `markEtlChanged()` | An origin switch of the ETL review changed (also detected on its own). |
| `setParameter(key, value)`, `setName(name)`, `setDescription(text)` | Edit the execution. |
| `runChecks()` | Apply pending edits, sync the ETL review, store the instance and run the data checks. |
| `setSolutionMode(on)`, `setSolutionFile(file)` | Developer mode: create with an uploaded solution. |
| `launchExecution()` | Apply pending edits, sync the ETL review, create the execution (or create it without running and upload the solution) and start following it. Resolves whether it was created; when not, `launch.error` says why. |
| `reset()` | Back to an empty execution ("Launch another"). |
| `startFrom(loadedExecution)` | An editable copy of a loaded execution: its data, parameters, description and name ("relaunch"). |
| `saveDraft()`, `readDraft()`, `discardDraft()`, `resumeDraft(draft)` | Keep the unfinished execution in the browser (IndexedDB, one per DAG and user): data, unapplied edits and the ETL review not yet sent. |

### The active draft

`src/composables/create-execution/activeDraft.ts`. `useExecutionDraft()` publishes the draft it
returns while its component is alive, so something outside the flow (an assistant, a help panel)
can read it, whether the flow is core's page or an app's own.

```ts
import { useActiveExecutionDraft } from '@cornflow-ui/core/composables/create-execution/activeDraft'

const activeDraft = useActiveExecutionDraft() // readonly shallow ref: the draft, or null
// activeDraft.value?.isLoaded, activeDraft.value?.execution.instance.data ...
```

It is `null` when no flow is open and goes back to `null` when the flow's scope is disposed (only
if that draft is still the active one: closing an older flow does not hide a newer one). With two
flows open at once, the last one created is the active one. The value is the same reactive object
the flow works with, so it can also be changed (`setInstance`, `setParameter`...); prefer reading.

## Blocks

`src/components/create-execution/`. The composite blocks take the draft; the small ones take
plain props, so they also fit a flow that keeps its own state.

| Block | Props | What it shows |
| --- | --- | --- |
| `ExecutionSteps` | `steps` (`{ key, title, hint, done, disabled }[]`), `current`; emits `go` | A bar of steps for a flow that goes by steps: buttons, the current one marked with `aria-current="step"`, the done ones with a check. Core's page does not use it. |
| `DataStep` | `draft`, `dragging`; emits `browse`, `files` | All of it is the drop target (`dragging` lights it up while files are dragged over the page that holds it): the prompt with "Browse", then what was understood from the files and what needs the user (see [Core's page](#cores-page)); with a database, the load filters and "Get data". `browse` asks the flow to open its file picker, `files` hands it the files dropped. |
| `ReviewStep` | `draft`; exposes `focus()` | The review: the overview, the list of tables in their groups and each table in its view (see [The review](#the-review-groups-and-views-of-the-tables)), with "Load filters", the Excel menu and "Maximize". Keep it mounted once shown: it applies the pending edits when launching. |
| `ReviewTableList` | `v-model` (the table's key, or null for the overview), `groups`, `collapsed` | The tables in their groups, with a search that says when nothing matches. `collapsed` folds it into a button. |
| `ReviewOverview` | `tables`, `rows`, `groups`; emits `open` | What was read, and the tables by group with their sizes; a table opens from it. |
| `SettingsList` | `rows` (`{ id, label, description, unit, column, value, changed, uploaded }[]`), `dense`, `readOnly`, `ariaLabel`; emits `update:value`, `revert` | A table of one record as settings; `dense` for the compact table. |
| `TableHeatmap` | `model` (from `buildHeatmap`), `rowTitle`, `columnTitle`, `valueTitle`, `ariaLabel`, `formatRow`, `formatColumn`, `formatValue` | The read-only grid tinted by value, moved through with the arrow keys. |
| `ExecutionDataCard` | `draft`, `highlight` | The data in one card, as core's page had it before the steps, with a "Load" button. Where the data comes from (files, or the database with or without load filters), the load errors and warning, and once loaded the tables to review and edit (`CreateExecutionReviewInstance`), with "Load filters", the Excel menu (download the data, or overwrite it with a workbook), "Reload" and "Maximize". The table fills the card: the card's table area is marked `data-table-bounds`, so the table takes its height from it instead of from the window. |
| `LaunchPanel` | `draft`, `v-model:collapsed`, `collapsible` (default true); emits `go`, `view`, `history` | Name, checks, parameters, what is missing, the note about unapplied edits or unchecked data, why the last launch failed, the developer menu, Resolve; folded, a strip; launched, `LaunchResult`. |
| `LoadFiltersForm` | `fields`, `values`, `showErrors`; emits `change` | The load filters in a grid. |
| `ChecksStatus` | `status`, `results`, `checkedAt`, `blocking`, `disabled`, `highlight`; emits `run` | Where the checks stand and what they found: one line per check with its count, errors first; any of them opens `ChecksDetailDialog`. |
| `ChecksDetailDialog` | `v-model`, `results`, `initialKey` | Every check as a table with the columns of the checks schema, with a search over its rows. |
| `ExecutionParametersForm` | `fields`, `values`, `solvers`, `defaultSolver`, `fromData`, `highlight`, `showErrors`; emits `change` | Parameters to decide on first, the ones with a default under "Advanced". |
| `ParameterInput` | `field`, `value`, `invalid`; emits `change` | One parameter's control. |
| `LaunchResult` | `name`, `execution`; emits `view`, `another`, `history` | The launched execution followed live. |
| `DraftBanner` | `draft`; emits `resume`, `discard` | A saved draft to pick up. |
| `ExitCreateExecutionDialog` | `modelValue`, `saving`; emits `save`, `leave`, `cancel` | Leaving half done. |

## The proposed name

When the data is loaded the execution gets a name, so launching needs no typing: the first file's
name in words ("plan_week_43.xlsx" → "Plan week 43"), or "Data of <date>" when it came from the
database, followed by the picked load filters ("· North plant"). A relaunch is named after the
execution it comes from. A name the user typed is never replaced.

An application changes the rule with `createExecution.proposeName`, a function that receives
`{ fileNames, filterLabels, fromExecution, date, locale, t }` and returns the name.

## Checklist for changing a flow (people and AI assistants)

- [ ] The change lives in the application's `src/app` (view, `config.ts`, locales); nothing under
      `node_modules/@cornflow-ui/core` is edited or copied.
- [ ] The flow gets its data and launches through `useExecutionDraft`, or, when its backend builds
      the executions, through that backend, and loads what it created with
      `store.fetchLoadedExecution(id)`.
- [ ] It is built with the blocks above and the `Core*` components; new pieces read the tokens.
- [ ] `createExecution.component` points at the view: in `core.parameters` for every DAG, or in
      `core.schemaOverrides.<dag>.parameters` for one DAG.
- [ ] New texts are in every language the app shows (`src/app/plugins/locales/`).
- [ ] What the user sees before launching still tells them what is missing (`draft.missing`).
