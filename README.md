# Cornflow-UI

Cornflow-UI is a Vue.js application that serves as the user interface for Cornflow. This is the base project, and it provides the general structure and functionalities for creating new applications.

# Application structure

Cornflow-UI follows a modular architecture organized into distinct functional areas. The application structure is designed to be flexible and adaptable to different optimization problems while maintaining consistency across implementations.

## Side menu

- The menu takes the full height of the window; the execution tab bar starts where it ends.
- It heads with **New execution**, a button filled in the app's primary colour, for a user who may
  create executions (the `project-execution` view). It starts a new execution afresh.
- It keeps apart what belongs to the loaded execution from what is the same for all of them. The
  loaded execution heads a block that holds its own groups: its input data, its results with the
  dashboards, and the app sections that need an execution (`requiresSelectedExecution`). The
  other groups follow, below a divider, the history first.
- **Folded** (default): a 56 px rail with the app's icon (with several DAGs, the initial of the
  active one on it), a round "+" for a new execution, the loaded execution (a dot in the colour of
  its state) boxed with the icons of its groups, one icon per shared group, and the user's
  initial. Resting the pointer on it opens the whole menu over the content; it folds again when
  the pointer leaves. Clicking an icon pins it open.
- **Expanded** (250 px; pinned, the content moves aside):
  - the full logo and the pin, which keeps the menu open or lets it fold again. Below, in one
    line, the app name and, with several DAGs, the active one (its label from `schemaLabels`); for
    a user who may switch DAG, that line is a pill that opens the module selector (see
    [Module selector and top bar](#module-selector-and-top-bar));
  - **New execution**, to the screen that creates one;
  - **Loaded execution**: the selected execution with its date and state. It opens the DAG's
    five latest executions (a dot in the colour of each state) to switch to, and "See full
    history". Picking one loads it if needed, selects its tab and opens its default view, as
    "Load" does in the history (see [Default view of an execution](#default-view-of-an-execution)).
    Its groups follow inside the same block; with none loaded, the block says what will show
    there;
  - the shared groups;
  - the user (to the user settings) and "Log out", which asks first.
- The groups are an accordion, one open at a time. An open group lists its pages, one level: a
  group of tables is one page, whose tables show as its tabs. The group of the current page opens
  on its own; closed, it shows a dot when it holds the current page, and how many pages it has.
- **Narrow screens** (768 px or less): pinned, the menu lies over the content with a scrim, and
  closes with the X.
- **Groups**, in order: the history of executions (a page of its own), the entries of premium
  modules, the app's sections (`appSections`), master data (one group per schema section, or a single
  "Master data"), and, with an execution selected, its input data and results with the
  dashboards; last, administration for admins when roles management is on. Each one is gated by
  the user's roles and the active DAG.
- **Location**: `components/AppDrawer.vue`, `components/app-drawer/DrawerGroup.vue` (a group
  and its pages), `components/app-drawer/DrawerExecutionList.vue`,
  `composables/navigation/useDrawerSections.ts` (the groups and their scope),
  `composables/navigation/useDrawerExecutions.ts` (the loaded and latest executions) and
  `composables/navigation/useExecutionLanding.ts` (the page a loaded execution opens on).

### Default view of an execution

Loading an execution, from the menu's selector or with "Load execution" in the history, and
"See the result" once one is launched open a page of it:

1. the page set by `executionDefaultView` in `core.parameters`: a route of the menu without its
   leading slash (`'plan-summary'`), or a group of routes for its first page (`'results'`,
   `'input-data'`);
2. else, or when the menu does not offer that page, the first page of its results;
3. else the first page of its input data; with neither, the user stays where they are.

```ts
parameters: {
  executionDefaultView: 'plan-summary', // null (default): the first page of the results
}
```

- **The pages are the menu's.** A page the user's role or the active DAG leaves out of the menu is
  never opened. With several DAGs, each one may set its own in `schemaOverrides`.
- **Without a solution** (queued, running, failed, infeasible…), the results are empty, so the
  execution never opens on a page of its results: it opens the default view when that is outside
  the results, else its input data.
- **From a page of the execution** (its input data, its results and dashboards, an app section
  with `requiresSelectedExecution`) the user stays on it, now with the other execution, so the same
  table can be compared between executions. From any other page (the history, master data,
  administration, the user settings) the default view opens.
- An execution that fails to load opens no page; the error says so.

### Execution tab bar

At the foot of the app, from where the side menu ends, a tab per loaded execution
(`components/ExecutionTabBar.vue`):

- Each tab has a dot in the colour of the execution's state, as the side menu shows it: a finished
  execution reads as its solution ("Optimal"), any other as its own state; a running one shows a
  spinner. The selected tab is marked; clicking it again deselects it.
- The × closes a tab; closing the selected one deselects its execution, as clicking it again does.
- From the keyboard the bar is a tab list: Tab reaches the selected tab, the arrows (and Home, End) move between tabs, Enter or Space selects one, and Delete closes it.
  A new execution starts from the side menu ("New execution").
- Premium modules may decorate the tabs (`decorateExecutionTabs`), e.g. the ⭐ of the current plan.

### Execution summary

The views of the loaded execution (input data, results, dashboard) carry a summary of it beside
their title (`components/ExecutionSummary.vue`): its name, the date it was created and its solver
under the name (the solver only where `showExtraProjectExecutionColumns.showSolver` is not
`false`), and its state as a badge, as the tab bar reads it. Resting the pointer on the name opens
the execution's details, as in the history.

An app says something else with `parameters.executionSummary` in `src/app/config.ts`: a function
that gets the loaded execution and the core's summary, and returns the `meta` line and/or the
`badges` it shows instead (`types/executionSummary.ts`); what it leaves out keeps the core's. Each
badge is a `label`, a `tone` (`neutral`, `primary`, `info`, `success`, `warning`, `danger`) and an
optional `title` (its tooltip):

```ts
executionSummary: (execution, defaults) => ({
  meta: `${execution.config.days} days · ${defaults.meta}`,
  badges: [
    { label: execution.config.mode === 'week' ? 'Strategic' : 'Operational', tone: 'info' },
    ...defaults.badges,
  ],
}),
```

The app's own views of the execution (`dashboardRoutes`, `appSections`) place it beside their
title with `<ExecutionSummary />` (`@cornflow-ui/core/components/ExecutionSummary.vue`). As a
parameter, a DAG can set its own (`schemaOverrides`).

## User settings

The user's own page (`views/UserSettingsView.vue`, reached from the user at the foot of the side
menu), a card per subject:

- **Account**: the name, e-mail, user name and roles of who is signed in.
- **Appearance**, when the app offers dark mode (`enableDarkMode`): light, dark or as the system
  is (see [Dark mode](#dark-mode)).
- **Language** of the app, among the ones it offers (`languages` in the app config).
- **Password**, when the app signs in with Cornflow (`auth.type: 'cornflow'`): the current one and
  the new one twice, with Cornflow's password policy ticked as it is typed (see
  [Password policy](#password-policy)). It is sent once it meets all of it. Changing it closes every
  session of the user, so the page goes to the sign-in to enter with the new one. When the password
  has expired or must be renewed, the card says so and the app keeps the user here until it is
  changed.
- **Two-factor authentication**, when the app signs in with Cornflow: whether it is on. Off, it can
  be turned on (a QR code and its secret for the authenticator app, its first code, and the
  one-time backup codes); on, it can be reset, for a changed or lost phone, after a confirmation.
  Resetting it closes every session of the user, so the page goes to the sign-in; a server that
  requires two-factor authentication asks for the enrollment again there. A server that does not
  offer two-factor authentication (Cornflow's `MFA_ENABLED` off, the default of security levels 1
  and 2) answers the enrollment with a 501, and the card says so in place of the button.
- **Personal access token**, when the app signs in with Cornflow and offers it
  (`enablePersonalTokens`, on by default): a long-lived token for scripts and integrations,
  read-only if asked, confirmed with a two-factor code when the user has it. It is shown once, and
  generating one revokes the previous one. A server with personal tokens off says so in place of
  the form.

## Roles management

The administrators' page (`views/RolesManagementView.vue`, under Administration when
`enableRolesManagement` is on): the roles of the app on the left, to filter the users by one (and,
with `allowEditRoles`, to add, rename and delete them); the users on the right, to search them and
edit their name, e-mail and roles.

On a Cornflow server with the security hardening:

- **Platform roles** (`platform_viewer`, `platform_planner`, `platform_admin`) belong to the staff
  that runs the deployment. A platform administrator is an administrator too, with platform-only
  actions on top (`store.isPlatformAdmin`).
- From security level 2 the server keeps the list of roles to platform administrators. Anyone else
  opening the page is told so, and keeps the users without the roles panel or the edit button
  (editing a user means picking among the roles), to unlock accounts and reset two-factor
  authentication. A server without platform roles keeps the whole page for every administrator.
- Granting a platform role the user does not have yet asks an administrator who has two-factor
  authentication for a code of their authenticator app.
- A locked account (too many failed sign-in attempts) shows so in its row, which can unlock it.
  The server decides who may: a client administrator at security levels 1 and 2, except for users
  with platform roles, and only a platform administrator at level 3; a refusal says so. Any
  administrator can reset a user's two-factor authentication, for a changed or lost phone. Both
  ask for a confirmation first.

### What each role may do (`rolesConfig`)

The app's `src/app/rolesConfig.ts` says, by role name, what each role may not do. A role it doesn't
name, or a user without roles, has no restriction. The backend still decides what each role may
call; this file hides what it would refuse.

- `forbidden_views`: the views the role doesn't open (out of the menu and of the router), such as
  `'project-execution'`. A user with several roles is kept out of a view when one of them forbids
  it.
- `defaultView`: where the role lands when the app's `defaultView` is forbidden to it.
- `read_only_schemas`: the DAGs whose executions the role only reads, `'*'` for every DAG. On them
  the user doesn't create executions, delete them, mark them as the current plan or edit their
  data or their instance. A user with several roles edits a DAG when one of them does.
  `useCanEditExecutions()` (`composables/useExecutionPermissions`) tells the app's own components
  whether the user edits the executions of the active DAG.

```ts
const rolesConfig: Record<string, RolePermissions> = {
  viewer: { read_only_schemas: ['*'] },
  analyst: { read_only_schemas: ['dag_a'] },
}
```

## Help menu and guided tours

The "?" button at the top right of every view opens the help menu: a tour of the app, the tour of
the page the user is on (when it has one), the help centre with the files of `helpMenuFiles` and
the licences.

A guided tour dims the window and goes step by step over the parts of the screen, each with a card
beside it. It shows only when the user starts it from the help menu. The tours
(`composables/onboarding/tours.ts`):

- **The app**: the side menu, a new execution, the loaded execution and its list of the latest
  ones, what every execution shares, the open executions, the help and the account.
- **Pages**:
  - the execution history: what each row and each part of the detail says;
  - create execution, with an example of checks that find errors and warnings, and how to fix the
    data;
  - the data tables (input data, results and master data), button by button, with the ways the
    table can be uploaded in bulk and where to read what a column holds;
  - user settings and roles management.

A step points at the element marked `data-tour="<target>"` and reads its title and text from
`onboarding.<tour>.<step>` in the locales. Besides, a step can:

- **Open what it shows** (`reveal`): a menu, the buttons of a row, the detail of an execution. The
  component that owns it says how with `onTourReveal('<part>', open)`, and the tour closes it when it
  moves on. `shownWith` names what must be on the screen for such a step.
- **Explain terms** (`terms`), read from `onboarding.<tour>.<step>.terms.<term>`, or the ones the
  page gives with `provideTourTerms('<target>', terms)` when they depend on what it holds.
- **Show an example** (`example`): a component drawn in the card, out of reach.

A step whose element is not on the screen (a button the user may not use, a panel of another state)
is left out. A popover a tour opens keeps the focus on the tour's card and only the tour closes it.

## Execution management section

The execution management section handles the complete lifecycle of optimization executions, from creation to historical tracking.

### Execution history

- **Purpose**: Provides a comprehensive view of all past executions
- **Features**:
  - Historical execution tracking with status monitoring
  - Execution loading and restoration capabilities
  - Filtering and search functionality
  - Execution metadata display (creation date, solver used, status, etc.)
- **Location**: `HistoryExecutionView.vue`

The history is a list and a detail side by side. The list has the filters, the number of
executions and the executions grouped by day; the detail shows the selected one (the newest when the
history opens):

```
List                                                           Detail
[🔍 Search by name or description]                             Plan week 42 · adjustment         ☆ 🗑
[📅 Date Last 30 days ▾] [Plant All ▾] [+ Add filter]          [Replanning]
11 executions                                 Clear filters    EXECUTION  ✓ Success
TODAY · 21 OCT  3                                              SOLUTION   ✓ Optimal
✓ Plan week 42 · adjustment [Replanning] After line 2   10:48  [Load execution] [Download Excel]
  • Optimal · admin · mip_solver · ⏱ 3 min 00 s                PROGRESS  ✓ Queued ── ✓ Execution ── ✓ Success
                                                               EXECUTION DATA · EXECUTION PARAMETERS
```

- **A row** shows the execution state, the name with its "replanning" and "current plan" tags, the
  description and the time; under them, the solution state, the user, the solver and the duration. Load and Excel are on the row when
  the pointer is on it, and resting the pointer opens a summary of the execution beside the list.
- **The detail** has, next to the name, "mark as current plan" (when the latest-plan module is
  on) and delete (after a confirmation); then the execution and solution states with their
  explanation, the server's message when the execution failed, load and download Excel, the progress (queued, running with the
  time used of its limit, and how it ended), its data and the parameters it was launched with
  (`configFields`, with their titles; a parameter fed by a frontend-automation table shows the name,
  not the id). The data rows follow `showExtraProjectExecutionColumns`: user name or full name,
  finish time, solver and time limit appear only where the app shows them.
- **Load** (on the row or in the detail) loads the execution, selects its tab and opens its
  default view (see [Default view of an execution](#default-view-of-an-execution)).
- **Narrow screens** (under 860px): the list takes the whole width, and selecting an execution
  replaces it with the detail and a "Back to the list".
- **Premium modules** add their own tags and actions with `viewSlots` on the
  `execution-history` view (see [Zones of the execution history](#zones-of-the-execution-history)).

- **Search**: keeps the executions whose name or description contains the text.
- **Table filters** (`executionFilters`, see below): one chip each, always there.
- **Date**: today, yesterday, last 7 days, last 30 days (the default) or a custom range.
- **Add filter**: a searchable menu, grouped, with the filters a user can add as chips and remove
  with their cross: execution state, user, solution state, solver and, when replanning is on
  (`enableRecalculationOnMasterEdit`), origin (model or replanning). Their options show how many
  executions each one leaves, given the search and the other filters.
- **Clear filters**: back to how the history opens.

The table filters and the date range go to the executions list request; the search and the added
filters work on the list already loaded. That list brings at most 100 executions per date range;
when it comes back full, the history says so and asks to narrow the date.

The chips are generic components (`components/core/filters/`: `FilterChip`, `DateFilterChip`,
`AddFilterMenu`); the filters on the loaded list live in
`composables/project-execution/useExecutionHistoryFilters.ts`. The list and the detail are
`components/project-execution/` (`ExecutionList`, `ExecutionListItem`, `ExecutionDetailHeader`,
`ExecutionStateBadge`), and what they show of an execution comes from
`composables/project-execution/useExecutionDetails.ts`.

#### Zones of the execution history

A premium module marks executions in the history, or adds an action to them, with `viewSlots` on
the view `execution-history`. Each component of a zone gets the execution as its `execution` prop
(`HistoryExecution`, see `useExecutionDetails.ts`) plus the slot's own `props`, and decides by
itself whether it shows for that execution:

| Zone                  | Where                                                              |
| --------------------- | ------------------------------------------------------------------ |
| `row-tags`            | A row of the list, after its tags. Inside the row's button: tags only, nothing interactive |
| `row-actions`         | A row of the list, after its actions (load, Excel, mark as current plan): icon buttons |
| `detail-tags`         | The detail, after the tags of the selected execution               |
| `detail-actions`      | The detail, the quick actions next to the name, before delete      |
| `detail-main-actions` | The detail, after its main actions (load, Excel, mark as current plan): buttons with text |

```ts
const myModule: PremiumModule = {
  id: 'my-module',
  viewSlots: [
    { view: 'execution-history', zone: 'row-tags', component: MyTag, props: { size: 'small' } },
    { view: 'execution-history', zone: 'detail-main-actions', component: MyAction },
    { view: 'execution-history', zone: 'row-actions', component: MyAction, props: { compact: true } },
  ],
}
```

The zones are rendered by `components/PremiumViewZone.vue`, which any core view can use for zones
of its own; `getPremiumViewSlots(view, zone)` (`plugins/extensions.ts`) lists what fills one.

### Execution history filters (optional)

Chips of the history filter bar (e.g. plant, program). They decide which executions the history
lists, and nothing else: a loaded execution shows as it is, and the master-data tables keep their
own column filters.

Their options come from a frontend-automation table (see
[Selectors fed by frontend-automation tables](#selectors-fed-by-frontend-automation-tables)):

```ts
// src/app/config.ts, core.parameters
executionFilters: [
  { key: 'plant_id', labelKey: 'filters.plant', icon: 'mdi-factory', joinFrom: 'plants.name' },
  { key: 'program_id', labelKey: 'filters.program', joinFrom: 'programs.name' },
],
executionsListEndpoint: { path: '/executions/', isExternal: true },
```

- `key`: query parameter of the executions list that carries the picked value.
- `labelKey`: i18n key or literal text of the selector label. `icon`: optional Material Design icon.
- `joinFrom`: `<table>.<column>` of the frontend-automation table the options come from.

Each selector offers "All" (no parameter) and one option per row of its table. A filter whose table
gives no options (or that the application has no frontend automation for) is not shown. The filters
are independent of each other. With several DAGs, the table is asked for the rows of the active DAG
(`?schema=<active DAG>`, see [Selectors fed by frontend-automation tables](#selectors-fed-by-frontend-automation-tables)),
and a DAG switch asks them again.

**Executions list.** Cornflow's `GET /execution/` ignores query parameters it does not know, so the
picked values only filter the list when it comes from an endpoint that does: the `get_list` the backend
declares for the DAG (see [Execution endpoints](#execution-endpoints-optional)) or, for every DAG,
`executionsListEndpoint`. That endpoint receives the same query parameters as `GET /execution/` plus
the picked values (the row `id`s), and returns the same shape.

⚠️ The backend decides which rows each user may see: the frontend-automation table and the
executions list have to leave out what the user may not use.

### Execution endpoints (optional)

By default every execution is read from Cornflow. A backend that serves the executions of a DAG its
own way (grouped, filtered by its own data, narrowed to what each user may see) declares, per DAG
and per operation, which of its endpoints the core uses instead. They come in the `executions` section of
`GET /external/frontend-config/`, the same answer that carries the
[load filters](#load-filters-get-externalfrontend-config):

```json
{
  "etl": { "...": "..." },
  "executions": {
    "dag_a": { "get_list": "/executions/" },
    "dag_b": {
      "get_list": "/executions/",
      "get_detail": "/executions/{id}/",
      "get_data": "/executions/{id}/data/"
    },
    "dag_c": {
      "get_list": "/executions/",
      "get_detail": "/executions/{id}/",
      "put_detail": "/executions/{id}/",
      "delete_detail": "/executions/{id}/",
      "get_data": "/executions/{id}/data/",
      "get_instance_data": "/instances/{id}/data/"
    }
  }
}
```

`dag_a` lists its history from the backend and does everything else through Cornflow. `dag_b`
reads its executions from the backend, and uploads solutions, deletes executions and reads
instances through Cornflow. `dag_c` does everything through the backend. Any other DAG does
everything through Cornflow.

**The request.** `GET /external/frontend-config/` is asked once after the login, with the user's
token, when the app has an external backend ([hasExternalApp](#hasexternalapp)). One answer covers
every DAG. Without an external backend, or with a 404 or any other error, every execution is read
from Cornflow.

**Where each operation goes.** Each operation on the executions of a DAG goes to the first source
that has it:

| Order | Source                                                                   | Covers                                                                              |
| ----- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 1     | `executions.<DAG>.<key>` of the frontend config, always under `/external` | Every key                                                                           |
| 2     | `executionsListEndpoint` of the app config                               | `get_list` only                                                                     |
| 3     | Cornflow                                                                 | `/execution/`, `/execution/{id}/`, `/execution/{id}/data/`, `/instance/{id}/data/` |

The list is resolved for the DAG it lists; the other keys for the active DAG. A DAG switch closes
the loaded executions, so an execution is never read with the endpoints of another DAG.

**The keys.**

Each key is one operation, named as the method of the request and what it acts on. Two keys may
declare the same route.

| Key                 | Request                                                                                                                                          | `{id}`                                              | Cornflow's            | What the core uses it for                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `get_list`          | `GET` with the query of `GET /execution/` (`schema`, `limit`, `creation_date_gte`, `creation_date_lte`) plus the picked [history filters](#execution-history-filters-optional) | -                                                   | `/execution/`         | The history and the latest executions                                                                                         |
| `get_detail`        | `GET`                                                                                                                                            | The execution                                       | `/execution/{id}/`    | The state of a running execution while it is polled, who launched a loaded execution and when it finished, the DAG of an execution |
| `put_detail`        | `PUT` with `{ data }`                                                                                                                            | The execution                                       | `/execution/{id}/`    | An uploaded solution                                                                                                          |
| `delete_detail`     | `DELETE`                                                                                                                                         | The execution                                       | `/execution/{id}/`    | A deletion from the history                                                                                                   |
| `get_data`          | `GET`                                                                                                                                            | The execution                                       | `/execution/{id}/data/` | Loading an execution (from the history, once created, the data checks while they run) and building its Excel download        |
| `get_instance_data` | `GET`                                                                                                                                            | The instance: the `instance_id` that `get_data` returns | `/instance/{id}/data/` | The instance of a loaded or downloaded execution                                                                             |

- A route is a path relative to `/external` that starts with `/`. `{id}` is replaced by the id, URL
  encoded; every key but `get_list` needs it.
- A route that is not usable (not a path, or without `{id}` where the id goes) is ignored with a
  warning in the console, and the read goes to the next source.
- The endpoints of a DAG serve **every** execution of that DAG, also the ones the core creates by
  itself: the data checks of an instance (read through `get_data` and `get_detail` while they run) and the
  historical KPIs. An endpoint that serves executions of its own, such as groups of executions,
  answers for a plain execution as Cornflow does.
- The backend decides what each user may see, as in the executions list.

**What the core reads from each answer.** The shape is Cornflow's:

| Key                 | Fields                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_list`          | A list. Of each item: `id`, `name`, `description`, `created_at`, `updated_at`, `state`, `message`, `config`, `log`, `indicators`, `data_hash`, `schema`, `instance_id`, `user_id`, `username`, `first_name`, `last_name` |
| `get_detail`        | `id`, `schema`, `state`, `updated_at`, `username`, `first_name`, `last_name`                                                                                                           |
| `put_detail`        | A 2xx status; the body is not read                                                                                                                                                      |
| `delete_detail`     | A 200 status                                                                                                                                                                            |
| `get_data`          | `id`, `instance_id` (required: the instance is read with it), `data`, `checks`, `name`, `description`, `created_at`, `state`, `message`, `log`, `config`, `data_filter` (optional) and, with `enableKpisResponseMerge`, `kpis` |
| `get_instance_data` | `id`, `data`, `checks`, `data_filter` (optional)                                                                                                                                        |

**Executions read in parts.** An execution too large to send whole (one with hundreds of plants or
products, each with rows per day) can come with some of its tables narrowed to one value. The
answer of `get_data` or of `get_instance_data` says so in `data_filter`:

```json
"data_filter": {
  "param": "plant",
  "title": { "en": "Plant", "es": "Planta" },
  "value": "P1",
  "options": [
    { "value": "P1", "label": "P1 · North" },
    { "value": "P2", "label": "P2 · South" }
  ],
  "tables": ["demand", "stock"]
}
```

| Field     | What it is                                                                         |
| --------- | ---------------------------------------------------------------------------------- |
| `param`   | The query parameter that picks the value                                           |
| `title`   | What is picked, as text or by language                                             |
| `value`   | The value the narrowed tables carry                                                |
| `options` | The values that can be picked, with the text the selector shows (`label`)          |
| `tables`  | The tables of that answer (instance or solution) narrowed to `value`               |

- Over each table in `tables`, the input data and the results show a bar with the value and a
  selector of `options`, with a search box. Picking another value reads the execution again, the
  solution and the instance alike, with `?<param>=<value>`, and keeps the table, the filters and
  the dashboard picked on it. The other tables show no bar.
- `param`, `title`, `value` and `options` are read from the solution's answer, and from the
  instance's when the solution has no `data_filter`. Each answer names its own `tables`.
- An answer without `data_filter` shows as it is, with no bar. One whose `data_filter` lacks a
  field, or has one of another type, is ignored with a warning in the console.
- A running execution that finishes is read again for the value it shows, and the Excel download
  of a loaded execution has the part on screen.
- The backend decides the value without `?<param>`, and answers for a value it does not offer as
  for any wrong request.

**What is always Cornflow's.** Creating instances and executions, launching data checks
(`POST /data-check/...`), the instance the create flow has just stored and checks
(`GET /instance/<id>/data/`), and the files of an execution generated by the backend
(`GET /execution/files/<id>/`).

Implementation: `utils/executionEndpoints.ts` (`resolveExecutionEndpoint`),
`utils/frontendConfig.ts`, `repositories/ExecutionRepository.ts`,
`repositories/InstanceRepository.ts` (`getInstance`, `getInstanceData`), `stores/general.ts`
(`fetchFrontendConfig`, `setExecutionDataFilterValue`). Executions read in parts:
`utils/executionDataFilter.ts`, `components/section-view/ExecutionDataFilterStrip.vue` and
`views/SectionView.vue`.

**Several DAGs.** The options come from the frontend-automation tables of the active DAG (a table
declared with `schemas` only offers its rows on those DAGs). A DAG switch loads the options again:
a filter keeps its value while the new DAG still offers it, and goes back to "All" otherwise. A DAG
can declare its own filters, or none, in `schemaOverrides` (see [Several DAGs in one application](#several-dags-in-one-application)).

### Blocks of premium modules in the frontend config

`GET /external/frontend-config/` can also carry blocks that premium modules read, indexed by DAG
name like `etl` and `executions`. Each block declares the operations the backend offers the
user, with the conventions of frontend automation:

```json
{
  "items": {
    "dag_a": {
      "exists": true,
      "get_list": {
        "url": "/external/items/history/",
        "method": "GET",
        "schema_arg": "schema",
        "parameters": [
          {
            "name": "start_date", "type": "string", "format": "date", "is_filter": true,
            "filter_info": { "filters_on": "start_date", "filter_type": "datetime_gte", "symmetric": "end_date" }
          },
          {
            "name": "end_date", "type": "string", "format": "date", "is_filter": true,
            "filter_info": { "filters_on": "end_date", "filter_type": "datetime_lte", "symmetric": "start_date" }
          }
        ],
        "response_detail_fields": {
          "type": "object",
          "properties": {
            "created": { "type": "string", "format": "date-time", "title": { "en": "Created", "es": "Creado" } }
          }
        }
      },
      "post_item": { "url": "/external/items/", "method": "POST" }
    }
  }
}
```

| Attribute                | What it is                                                                       |
| ------------------------ | -------------------------------------------------------------------------------- |
| `url`, `method`          | The endpoint, under `/external` (with or without that prefix), and its method     |
| `schema_arg`             | The query argument that carries the DAG; `null` or absent when none is sent       |
| `parameters`             | Query parameters as in frontend automation (`is_filter`, `filter_info`)          |
| `response_detail_fields` | JSON schema of the fields the answer adds, each with a `type`, an optional `format` and a `title` (text or by language) |

An operation the user's role does not have is left out of the block or comes as `null`.
`utils/frontendConfigOperations.ts` reads these conventions for the modules:
`frontendConfigBlockOfDag` (the block of a DAG), `isFrontendConfigOperation`,
`resolveFrontendConfigRequest` (the method, the path for the API client and the query, with the
DAG in `schema_arg`), `detailFieldsOf` and `dateRangeFilterOf` (the `datetime_gte`/`datetime_lte`
pair of a list). What each block means is up to the module that reads it. The core itself reads
the `replanning` block, which makes the data of an execution editable (see
[Editing the data of an execution](#editing-the-data-of-an-execution)).

### Create execution

- **Purpose**: bring the data of a new execution in, review it, check it, set its parameters and
  launch it.
- **Flows** (`createExecution` in `src/app/config.ts`, see
  [docs/create-execution-flows.md](docs/create-execution-flows.md)):
  - **Core's page** (default): one page, the data card on the left and the launch panel on the
    right.
  - **The app's own** (`component`), on every DAG: built with the same logic
    (`useExecutionDraft`) and blocks, or creating its executions through the app's backend.
  - **A DAG's own** (`component` in the DAG's entry of `schemaOverrides`), which takes precedence
    over the app's on that DAG.
- **Features**:
  - Data from one or several files, or from the database through the ETL (files replace the
    tables with the same name)
  - Load filters asked before the data is brought, as the backend describes them for each DAG - see
    [Load filters](#load-filters-get-externalfrontend-config)
  - Schema errors grouped by table in plain words, with a download of all of them
  - Review and edit of the tables, comparison with master tables, ETL origin switches; the table
    fills the data card, and the card's header has the Excel menu (download the data, or
    overwrite it with a workbook) and "Maximize"
  - Data checks, out of date as soon as the data changes; optionally blocking. Each check reads as
    one line with what it found, and its detail is a table titled from the checks schema (a check
    or column without `title` shows its key in words)
  - Parameters: the ones to decide on first, the ones with a default under "Advanced"
  - What is still missing to launch, each item taking the user to it
  - A proposed name, the launched execution followed live, a draft kept when leaving half done,
    and relaunching an execution with changes
- **Location**: `CreateExecutionFlowView.vue` (the route), `CreateExecutionView.vue`,
  `components/create-execution/`, `composables/create-execution/`
- **Configuration**: `createExecution`, `executionSolvers`, `solverConfig`, `configFieldsConfig`,
  `configFields`, `etl`, `enableBlockAdvanceOnCheckErrors` and `isDeveloperMode` in
  `src/app/config.ts` - see [Create execution configuration](#create-execution-configuration)

### Master table matching (instance synchronization)

The application can automatically detect when uploaded instance tables match existing master (configuration) tables. This feature enables users to synchronize data between uploaded instances and master tables.

#### How it works

1. **Automatic detection**: When an instance is uploaded, the system compares table names with existing master tables using intelligent name normalization
2. **Difference calculation**: For matched tables, the system calculates detailed differences (added, removed, modified, identical rows)
3. **User choice**: Users can choose how to handle each matched table:
   - **Keep uploaded**: Use uploaded data for this execution without modifying the master table
   - **Use master**: Replace uploaded data with current master table data
   - **Update master**: Overwrite the master table with the uploaded data (requires `overwrite_all` permission)

#### Table name matching

The system uses intelligent name normalization to match tables with different naming conventions. The following formats are automatically recognized and matched:

- **snake_case**: `e_tabla_maestra` matches `e_tabla_maestra`
- **camelCase**: `eTablaMaestra` matches `e_tabla_maestra`
- **kebab-case**: `e-tabla-maestra` matches `e_tabla_maestra`
- **lowercase**: `etablamaestra` matches `etablamaestra` (if both use the same format)

The normalization process:

1. Converts all names to lowercase
2. Normalizes separators (hyphens and underscores are treated equivalently)
3. Detects camelCase patterns and converts them to snake_case for comparison

Examples of matched table names:

- `e_tabla_maestra` ↔ `eTablaMaestra` ↔ `e-tabla-maestra` ↔ `ETablaMaestra`
- `productos` ↔ `Productos` ↔ `PRODUCTOS`
- `config_avanzada` ↔ `configAvanzada` ↔ `config-avanzada`

#### Visual indicators

- The tab of a table with a master table shows whether it is identical to it or has differences
  (a spinner while comparing, an alert when the comparison failed).
- A bar over the table names the master table and counts the rows only in the loaded data (+),
  only in the master (−) and modified (✎), or says "Identical". Its menu offers "Use master data"
  and "Save to master", each after a confirmation.

#### Data comparison

"Compare" opens the comparison of the table with its master:

- **Summary**: the rows on each side and four cards (new, removed, modified, identical).
- **Side by side**: the loaded rows and the master rows aligned row by row, the cells that differ
  tinted. Each row can be removed from the loaded data or restored from the master.
- **Changes**: one card per row that differs, filtered by kind; a modified field shows the master
  value struck through and the loaded one.

What is done here stays as pending changes of the table, reviewed and applied like any other edit.

#### Tables loaded from the database by the ETL

When the data is loaded through the ETL backend (`etl.useEtlBackend`), its response may carry
`__metadata__.tables_from_db` with the names of the tables it read from the database. The ETL
often filters those tables (for example by date), so comparing them with the full master table
would flag rows that were left out on purpose. For those tables the comparison baseline is the set
of rows the ETL returned: they start as identical, and only the edits made in the review show up
as differences. Loading the data again takes a new baseline; a saved draft keeps it, so a resumed
draft still shows the edits saved before as differences. After `POST /etl/update/`, a response that
carries `__metadata__.tables_from_db` takes a new baseline from its own rows; one without it keeps the
baseline of the load.

This needs no configuration and does not depend on `etl.enableEtlMetadataAndReview`, which only
adds the origin switches and the `POST /etl/update/` call.

#### Configuration

Enable or disable the feature in `src/app/config.ts`:

```typescript
parameters: {
  enableMasterTableMatching: true, // Enable/disable the entire master table matching feature
}
```

When `enableMasterTableMatching` is set to `true` (default), the feature is active and users will see:

- Match indicators on table tabs showing synchronization status
- Action bar with options to compare, use master data, or update master tables
- Data comparison modal for detailed side-by-side comparison

When set to `false`, the feature is completely disabled:

- No match detection is performed
- No indicators or action buttons are shown
- The instance review step works as a simple data viewer/editor

#### Foreign key handling

Master tables read their foreign key relationships from the frontend-automation schema:

- **`columns_to_join`**: on a foreign key field, the display fields joined from the referenced table
- **`join_from`**: on a display field, the `<table>.<column>` it shows
- **`join_key`** (optional): on a foreign key field, the `<table>.<column>` of the referenced table the foreign key holds. Without it, the foreign key holds the referenced row's `id`

The table shows each display field from the referenced row whose `join_key` column (or `id`) equals the foreign key. When a row is added or a reference is changed ("Save all", Excel upload, overwriting a master table), the display value is looked up in the referenced table and the foreign key gets that row's `join_key` column (or `id`). Only the foreign key is sent to the backend, not the display fields. On an edited row, the foreign keys whose display fields the user did not change are sent as stored.

Example schema with a foreign key that holds the `id`:

```json
{
  "factoria_id": {
    "type": "integer",
    "columns_to_join": ["factoria_nombre", "factoria_codigo"]
  },
  "factoria_nombre": {
    "type": "string",
    "join_from": "factorias.nombre"
  }
}
```

When uploading data with `factoria_nombre = "Factory A"`, the system:

1. Looks up "Factory A" in the `factorias` table
2. Gets the corresponding `id`
3. Sends `factoria_id = 123` to the backend
4. Removes `factoria_nombre` from the payload

Example schema with a foreign key that holds a business key of the referenced table:

```json
{
  "origin_building_code": {
    "type": "integer",
    "columns_to_join": ["origin_building"],
    "join_key": "buildings.building_code"
  },
  "origin_building": {
    "type": "string",
    "join_from": "buildings.name"
  }
}
```

Here `origin_building = "North"` sends the `building_code` of the "North" row, and a stored `origin_building_code = 19` shows the name of the building whose `building_code` is 19.

#### Joins between the tables of an execution

The instance and solution schemas of a DAG use the same three keys between their own tables. The
`<table>` of `join_key` and `join_from` is the table's name in the schema:

```json
{
  "rooms": {
    "type": "array",
    "items": {
      "type": "object",
      "properties": {
        "room_code": { "type": "integer" },
        "building_code": {
          "type": "integer",
          "join_key": "buildings.building_code",
          "columns_to_join": ["building_name"]
        },
        "building_name": {
          "type": "string",
          "readOnly": true,
          "join_from": "buildings.name"
        }
      }
    }
  }
}
```

- The referenced rows are those of the table of that name in the same execution: in the part the
  table belongs to (instance or solution) or, when it has no such table, in the other one. The
  backend is not asked for them.
- The foreign key is hidden; `building_name` shows the name of the building whose
  `building_code` is the row's.
- When the data of the execution can be edited (replanning or solution recalculation),
  `building_name` is a selector with the names of `buildings`. The row keeps the foreign key and
  the joined columns in the execution's data, so picking a building also sets `building_code`
  and the other joined columns to those of the row picked; clearing it clears them.

#### Implementation details

- **Composable**: `useMasterTableMatch.ts` manages detection, comparison, and synchronization
- **Components**: `DataComparisonDialog.vue` displays the comparison (its lines come from
  `utils/dataComparison.ts`); `TableSourceStrip.vue` is the bar over the table
- **Integration**: `ExecutionDataView.vue` renders the match indicators and the bar

## Configuration tables section (optional)

The configuration tables section is dynamically generated based on backend schema definitions. This section only appears when the backend provides frontend-automation schema data.

### Frontend-automation system

The frontend-automation system is a powerful schema-driven approach that automatically generates CRUD interfaces for master data tables. This system eliminates the need for manual table interface development and ensures consistency across different projects.

#### How it works

1. **Schema definition**: The external backend provides an OpenAPI-compatible schema through the `GET /external/frontend-automation/` endpoint, asked once after the login when the app has one ([hasExternalApp](#hasexternalapp)). Without an external backend there is no master data
2. **Dynamic generation**: The frontend automatically transforms this schema into interactive table interfaces
3. **CRUD operations**: Full Create, Read, Update, Delete functionality is generated based on schema definitions
4. **Three-level hierarchy**: Tables are organized as **Section → Group → Table** for navigation (sections and groups are optional)

#### Schema structure

The frontend-automation schema includes `available_automations` (tables, groups, and optional sections), plus OpenAPI `paths` and `definitions`:

```json
{
  "available_automations": {
    "sections": {
      "master-tables": {
        "title": { "en": "Master tables", "es": "Tablas maestras" },
        "icon": "mdi-database"
      },
      "historical-tables": {
        "title": { "en": "Historical data", "es": "Histórico" },
        "icon": "mdi-history"
      }
    },
    "groups": {
      "group_name": {
        "title": "Group Display Name",
        "icon": "mdi-icon-name",
        "section": "master-tables"
      }
    },
    "tables": {
      "table_name": {
        "title": "Table display name",
        "group": "group_name",
        "section": "master-tables",
        "icon": "mdi-icon-name",
        "get_list": { "url": "/api/endpoint", "http_method": "GET" },
        "post_item": { "url": "/api/endpoint", "http_method": "POST" },
        "put_item": { "url": "/api/endpoint", "http_method": "PUT" },
        "delete_item": { "url": "/api/endpoint", "http_method": "DELETE" },
        "post_bulk": { "url": "/api/endpoint", "http_method": "POST" }
      }
    }
  },
  "definitions": {
    "TableName": {
      "properties": {
        "field_name": {
          "type": "string",
          "title": "Field display name"
        }
      }
    }
  }
}
```

##### Required fields

The `required` array in each table definition lists property names that must be filled:

- **Create modal**: Required fields are shown and cannot be left empty; the form does not submit until all required fields are valid.
- **Validation**: Submitting (Add/Save) is blocked when any required field is missing; an error message is shown.

```json
{
  "definitions": {
    "MyTable": {
      "properties": {
        "id": { "type": "integer", "readOnly": true },
        "programa": {
          "type": "string",
          "title": { "en": "Program", "es": "Programa" }
        },
        "periodo": {
          "type": "string",
          "title": { "en": "Period", "es": "Periodo" }
        }
      },
      "required": ["programa", "periodo"]
    }
  }
}
```

##### Date and time formats (string + format)

For `type: "string"`, the optional `format` property controls the input and display:

| `format`    | Input in the table                       | Description            |
| ----------- | ---------------------------------------- | ---------------------- |
| `date`      | Date picker / `type="date"`              | Date only (YYYY-MM-DD) |
| `date-time` | Datetime input / `type="datetime-local"` | Date and time          |
| `time`      | Time input / `type="time"`               | Time (HH:mm)           |

These apply when editing a cell, in the row being added, in bulk edit and in the review of the pending changes. The table shows the values in the user's format (27/10/2026, 27/10/2026 14:30).

Example:

```json
{
  "fecha_inicio": {
    "type": "string",
    "format": "date",
    "title": { "en": "Start Date", "es": "Fecha Inicio" }
  },
  "fecha_fin": {
    "type": "string",
    "format": "date",
    "title": { "en": "End Date", "es": "Fecha Fin" }
  }
}
```

##### Parameters (paths)

Endpoints in the schema are described in the **`paths`** block (OpenAPI style). Each path can define **parameters** for the request:

- **Path parameters**: e.g. `id` or `idx` for operations on a single item (`in: "path"`).
- **Query parameters**: e.g. filters, `limit`, `offset` for list operations (`in: "query"`).
- **Body parameters**: request body for POST/PUT/PATCH (`in: "body"` with `schema` / `$ref`).

For **GET list** (e.g. `paths["/my-entities/"].get.parameters`), query parameters can include metadata so the frontend builds filter UI automatically:

- **`is_filter`**: `true` for parameters that act as list filters.
- **`filter_info`**: object with:
  - **`filters_on`**: column name the filter applies to (or `null` for global/limit/offset).
  - **`filter_type`**: e.g. `string_contains`, `numeric_eq`, **`datetime_gte`**, **`datetime_lte`**, etc.
  - **`symmetric`**: name of the “pair” parameter for range filters (see below).

If a table’s `get_list` in `available_automations.tables` does **not** include a `parameters` array, the frontend **merges** the GET method’s `parameters` from the matching path (by URL) into that table’s `get_list`. So you can define parameters only in `paths` and the UI will still use them.

###### Search and column filters

- **Search**: a filter parameter with `filters_on: null` and `filter_type` `any_column_contains` (or `string_contains`, `string_eq`, `string`, `search`) receives the text typed in the table search. The list reloads with it, and the Excel download sends it too.
- **Column filters**: each filter is sent in the parameter of its column (`filters_on`) whose `filter_type` expresses its operator:

  | Operator | `filter_type` |
  | --- | --- |
  | is | `string_eq`, `numeric_eq`, `datetime_eq`, `time_eq`, `boolean` |
  | is not | `string_not_eq`, `numeric_not_eq`, `*_not_eq`, `boolean` (sent with the opposite value) |
  | contains | `string_contains` |
  | is empty | `value_is_none` (sent as `true`) |
  | has any value | `value_is_not_none` (sent as `true`) |
  | is between | `numeric_gte` / `numeric_lte`, `datetime_gte` / `datetime_lte`, `time_gte` / `time_lte` |
  | is any of | with one value, as "is"; with several, on the loaded rows |

  A filter that no parameter of its column expresses ("starts with", for instance) is applied to the rows already loaded, so it is never dropped. With server pagination that only covers the loaded page, so declare the parameter in the backend for every operator the column needs.

###### Date range filters (from / to)

When the GET list has two date query parameters (`format: "date"`) with:

- `is_filter: true`
- `filter_info.filter_type`: **`datetime_gte`** and **`datetime_lte`**
- `filter_info.symmetric`: each parameter’s name pointing to the other (e.g. `delivery_date_gte` ↔ `delivery_date_lte`)

the frontend shows a **date range** filter to the **left of the Search** bar: two date inputs (from / to) and an optional clear button. This block is only rendered when the table has such parameters. The list request is sent **when both dates are set** (with a short debounce); clearing either date resets the filter and reloads without those query params. Ranges over date-times (`format: "date-time"`) are filtered from the filters panel like the other columns.

Example in `paths`:

```json
"/orders/": {
  "get": {
    "parameters": [
      {
        "name": "delivery_date_gte",
        "in": "query",
        "required": false,
        "type": "string",
        "format": "date",
        "is_filter": true,
        "filter_info": {
          "filters_on": "delivery_date",
          "filter_type": "datetime_gte",
          "symmetric": "delivery_date_lte"
        }
      },
      {
        "name": "delivery_date_lte",
        "in": "query",
        "required": false,
        "type": "string",
        "format": "date",
        "is_filter": true,
        "filter_info": {
          "filters_on": "delivery_date",
          "filter_type": "datetime_lte",
          "symmetric": "delivery_date_gte"
        }
      }
    ],
    "responses": { "default": { "schema": { ... } } }
  }
}
```

- **Sections** (optional): Top-level blocks in the navigation (e.g. "Master tables", "Historical data"). Defined in `available_automations.sections`. When present, they always appear **above** the default "Master data" section in the app drawer.
- **Groups**: Mid-level grouping; each group can specify a `section` so its tables appear under that section.
- **Tables**: Each table has `group` and optionally `section`. Table `section` overrides the group’s section when set; if neither table nor group has a section, the table is listed under the default "Master data" block.

#### Features

- **Automatic interface generation**: Tables, forms, and validation are generated from schema
- **Multi-language support**: Titles and descriptions support multiple languages
- **Foreign key relationships**: Automatic handling of foreign key dependencies
- **Bulk operations**: Support for bulk upload, update, and delete operations
- **Filters**: a filter per column, edited by its type (text, number range, dates, list of values, yes/no); list query parameters (section 3.1) take the filters they can apply, and date range filters (from / to) when the path defines date `datetime_gte` / `datetime_lte` params with `symmetric`. The rest apply to the loaded rows
- **Editing**: cell by cell, like a spreadsheet; the changes stay pending until they are reviewed and saved (see [Data tables](#data-tables))
- **Export functionality**: Excel export for all table data
- **Restore base data**: When a table declares `reset` (`{ "url": "...", "http_method": "POST" }`, no body), its more-actions menu offers "Restore base data". After a confirmation, the backend discards the user's own changes on that table, the changes staged in the table and not saved yet are dropped too, and the table reloads with the current search and filters. The schema is built for each user, so the backend declares `reset` only to those who may call it.

#### Navigation hierarchy (sections and groups)

Navigation is built as **Section → Group → Table**:

1. **Sections** (optional): If `available_automations.sections` is defined, each section becomes a top-level block in the drawer (with title and icon). Schema-defined sections are always shown **above** the single default "Master data" section. Tables without a section (and tables whose section is not in the schema) are listed under "Master data".
2. **Groups**: Tables with the same `group` appear together (e.g. as tabs). A group can have a `section` so all its tables appear under that section.
3. **Tables**: Each table has `group` and optionally `section`. Table-level `section` overrides the group’s section. Tables with no section (and no group section) go under "Master data".

So you can have: (a) only groups and tables (one "Master data" block), or (b) sections from the schema first, then the "Master data" block for any tables that have no section.

#### Sub-sections within frontend-automation sections

You can add **custom sub-sections** (e.g. dashboards or custom views) inside any section that comes from the schema (`available_automations.sections`). Those sub-sections are configured in `src/app/config.ts` and appear in the drawer under that section, alongside the section’s tables.

- **Configuration**: In `createAppConfig()`, set `frontendAutomationSectionSubsections`: a map from **section id** (same as in the schema, e.g. `operations`) to an array of sub-section definitions.
- **Each sub-section** has: `path` (URL segment, e.g. `dashboard`), `name`, `titleKey` (i18n), `icon`, and `component` (lazy-loaded Vue component), and optionally `roles` and `schemas` to show it only to some roles or on some DAGs, and `beforeTables` to list it before the section's tables.
- **Route**: Sub-sections are served under `/configuration/section/{sectionId}/{path}` (e.g. `/configuration/section/operations/dashboard`).
- **Drawer**: The app merges these entries into the master data navigation: for each schema section, the drawer shows the sub-sections with `beforeTables`, then the section’s tables, then the other sub-sections. All configuration for this feature lives under `src/app/` (config, views, locales).
- **Premium modules** add sub-sections too, with `sectionSubsections` (same fields plus `sectionId`, and `isVisible` for gating on their own state). In each place, theirs come before the app's; with the same `path` in both, the module's is the one served.
- **Landing page**: `defaultView` may point to a sub-section, e.g. `'configuration/section/operations/dashboard'`. Role gating reads its first segment (`configuration`): a role that may not open master data lands on its own `defaultView`.

Example: add a dashboard view inside the "Operations" section:

```typescript
// src/app/config.ts
frontendAutomationSectionSubsections: {
  operations: [
    {
      path: 'dashboard',
      name: 'Operations Dashboard',
      titleKey: 'operations.dashboardTitle',
      icon: 'mdi-view-dashboard',
      component: () => import('@/app/views/OperationsDashboardView.vue'),
    },
  ],
},
```

Add the corresponding keys (e.g. `operations.dashboardTitle`) in `src/app/plugins/locales/` (en, es, fr) and create the view component in `src/app/views/`.

#### Tables kept out of the menu

A table declared with `"visible": false` stays in the master-data configuration, so the app and
other tables can still use it (lookups, filters, master-table matching, its `model_table_name`),
but the drawer does not list it, nor does the page of its group show it as a tab. Omitting
`visible`, or `"visible": true`, lists the table as usual.

```json
{
  "available_automations": {
    "tables": {
      "cards": {
        "group": "staff",
        "title": { "en": "Cards", "es": "Tarjetas" },
        "visible": false,
        "get_list": { "url": "/table/cards/", "http_method": "GET" }
      }
    }
  }
}
```

A section whose tables are all hidden is not listed either.

#### Multi-schema access control

Tables can be restricted to users who have access to specific schemas (DAGs). This is controlled by the optional `schemas` property in the table configuration.

##### Configuration

```json
{
  "available_automations": {
    "tables": {
      "productos": {
        "group": "logistics",
        "title": { "en": "Products", "es": "Productos" },
        "get_list": { "url": "/table/productos/", "http_method": "GET" }
        // No "schemas" → visible to ALL users
      },
      "tarifas_especiales": {
        "group": "logistics",
        "title": { "en": "Special Rates", "es": "Tarifas Especiales" },
        "schemas": ["schema_cliente_a"],
        "get_list": {
          "url": "/table/tarifas-especiales/",
          "http_method": "GET"
        }
        // Only visible to users with access to "schema_cliente_a"
      },
      "configuracion_avanzada": {
        "group": "settings",
        "title": { "en": "Advanced Config", "es": "Config. Avanzada" },
        "schemas": ["schema_cliente_a", "schema_cliente_b"],
        "get_list": { "url": "/table/config-avanzada/", "http_method": "GET" }
        // Visible to users with access to "schema_cliente_a" OR "schema_cliente_b"
      }
    }
  }
}
```

##### Behavior

| `schemas` Property         | Who Can See the Table                             |
| -------------------------- | ------------------------------------------------- |
| Not defined                | **All users** (default behavior)                  |
| `["schema_a"]`             | Only users with access to `schema_a`              |
| `["schema_a", "schema_b"]` | Users with access to `schema_a` **OR** `schema_b` |
| `[]` (empty array)         | **No one** (table hidden)                         |

A table with `schemas` is also shown only while the session works on one of those DAGs: in a
deployment with several DAGs (see [Several DAGs](#several-dags-in-one-application)),
switching DAG switches the master-data tables with it.

##### How user schemas are determined

In a deployment that lists several DAGs (`schema` with several names in the external configuration), the core asks
Cornflow which DAGs the user may use (`GET /schema/`, from Cornflow's DAG permissions) right after
the login, and those are the user's schemas.

- With a **single DAG** the core makes no such request: the user has no schema restriction and
  sees every table of the active DAG
- With **several DAGs**, the user only sees tables whose `schemas` include one of the DAGs Cornflow
  grants them

##### Use cases

| Scenario                     | Configuration                         |
| ---------------------------- | ------------------------------------- |
| Table for all users          | Don't add `schemas` property          |
| Table for specific client    | `"schemas": ["client_dag_name"]`      |
| Table for multiple clients   | `"schemas": ["client_a", "client_b"]` |
| Shared table across projects | Don't add `schemas` property          |
| Project-specific table       | `"schemas": ["project_dag"]`          |

##### Important notes

- The `schemas` values must match the DAG names the user has access to
- If a user has access to **any** of the listed schemas, the table is visible
- Groups are still shown even if some tables within them are hidden (only visible tables appear as tabs)
- This filtering happens in the frontend; the backend still has to refuse what a user may not use

#### Tables several DAGs share

A table several DAGs share (its `schemas` list more than one, or none) can hold rows that apply to
one DAG or another, e.g. a `demand` table with a `plant_id` column where each DAG plans the plants
of one type. In a deployment with several DAGs (`schema` with more than one name), every list
(`get_list`) and every download (`download_excel_table`) of a frontend-automation table carries
the active DAG as `schema`, the same name Cornflow takes in `GET /execution/?schema=`, next to the
parameters the request already has (page, column filters, search):

```text
GET /demand/?schema=<active DAG>&limit=50&offset=0&plant_id=3
GET /demand/excel/?schema=<active DAG>&plant_id=3
```

- The backend can use it to return only the rows of that DAG. A backend that ignores it returns
  every row, so the parameter is safe to send to any table.
- With a single DAG the requests carry no `schema`.
- `TableRepository` adds it to `getList` and `downloadExcel`, so every list the core asks gets it:
  the tables of the frontend-automation sections and their pages, the referenced tables of joined
  columns, the [selectors fed by frontend-automation tables](#selectors-fed-by-frontend-automation-tables)
  and the master tables matched against the data of an execution.
- A DAG switch builds the views again, so the open table is asked again from its first page with
  the new DAG. The referenced tables are cached per DAG: the first one asked on the new DAG empties
  the cache, and rows that arrive late for the DAG left behind are not kept.

What a backend receives, and what it should do with it, is in
[docs/backend-several-dags.md](docs/backend-several-dags.md).

#### Selectors fed by frontend-automation tables

When a selector offers values that live in the database (an [execution history filter](#execution-history-filters-optional),
a [load filter](#load-filters-get-externalfrontend-config)), its options **always come from a
frontend-automation table**. The selector names the table and the column it shows with
`join_from`, in the same `<table>.<column>` format frontend automation uses for foreign keys:

```text
join_from: "plants.name"
            │       └── column shown as the option text
            └────────── frontend-automation table whose list gives the options
```

- The options are the rows of the table's `get_list` (e.g. `GET /plants/`), as the backend returns
  them for the user.
- The value of each option is the row's `id`; that is what the filter sends and what the execution
  config stores.
- The text is the row's value in the named column.

**Several DAGs.** The list carries the active DAG as `schema`, as every list of a
frontend-automation table does (see [Tables several DAGs share](#tables-several-dags-share)):
`GET /plants/?schema=<active DAG>`. The backend can use it to offer only the rows that apply to
that DAG, e.g. a `plants` table with a `type` column where each DAG plans the plants of one type.
On a DAG switch every selector asks its options again, so it never offers the rows of the DAG left
behind; a history filter whose value the new DAG does not offer goes back to "All".

⚠️ **It needs frontend automation.** The table has to be one of the application's
frontend-automation tables. In a project without frontend automation these selectors cannot be
used for now: they get no options, and the browser console says which table is missing.

#### Actions of a premium module in a table's title

A premium module adds actions to the title of a table, next to the execution summary when there is
one, with `viewSlots` on the view `section-view`, zone `title-actions`. It is the view of the
master tables and of the instance and solution tables of an execution. Each component gets, plus
the slot's own `props`:

| Prop          | Value                                                                  |
| ------------- | ---------------------------------------------------------------------- |
| `tableKey`    | The table on screen: the selected tab in a group, the route's table otherwise |
| `sectionType` | `configuration` (master tables), `input-data` or `results`             |
| `reload`      | Function that reads the table on screen again from the backend; returns a promise. For an action that changes its rows, such as an import or a sync |

The component decides by itself on which tables it shows, and renders nothing on the others:

```ts
const myModule: PremiumModule = {
  id: 'my-module',
  viewSlots: [{ view: 'section-view', zone: 'title-actions', component: ImportButton }],
}
```

An app passes its own modules to `createCornflowApp` (or `createEnterpriseApp`) in
`premiumModules`.

#### Implementation details

- **Repository**: `SchemaRepository.ts` fetches the schema and returns both table config and `available_automations.sections`; the store keeps sections in `masterDataSections`.
- **Utils**: `schemaUtils.ts` transforms the schema (including sections and per-table `section` from table/group) into the internal config format.
- **Service**: `FrontendAutomationService.ts` provides `getMasterDataNavigationWithSections()` to build section → group → table navigation; schema-defined sections are ordered above the default "Master data" block.
- **Drawer**: `useDrawerSections.ts` makes one group per schema section when there are any, and a single "Master data" group otherwise. It merges in the sub-sections of the premium modules (`sectionSubsections`) and of the app (`frontendAutomationSectionSubsections`) (see [Sub-sections within frontend-automation sections](#sub-sections-within-frontend-automation-sections)).
- **Component**: `SectionDataTable.vue` renders each table with `CoreDataTable` (see [Data tables](#data-tables)).
- **View**: `SectionView.vue` manages table display and navigation.
- **Section sub-sections**: Routes for sub-sections use `configuration/section/:sectionId/:subsectionKey`; `ConfigurationSectionSubsectionView.vue` loads and renders the component that `utils/sectionSubsections.ts` finds for it, from the premium modules or the app config.

## Input data section

The input data section appears only when an execution is loaded and displays instance data tables.

### Instance tables

- **Purpose**: Display and manage input data for optimization problems
- **Data Source**: Instance schema from the backend
- **Features**:
  - Dynamic table generation from instance schema
  - Read-only data display (instances cannot be modified after creation)
  - Export capabilities for data analysis

### Table organization

Instance tables are organized based on schema definitions:

1. **Default grouping**: If no specific groups are defined, all tables are grouped under "Input tables"
2. **Custom grouping**: Tables can be organized into logical groups as defined in the schema
3. **Individual tables**: Each table can have its own dedicated view
4. **Hidden tables**: A table declared `"visible": false` in the schema gets no drawer entry and no tab, and is left out of the Excel download. Its data stays in the instance or solution, so custom dashboards can still read it — the usual case for tables that only feed a dashboard
5. **Tables without schema**: An array table present in the data but not declared in the schema is listed only when `showTablesWithoutSchema` is `true`. It joins the default group and takes its columns and their types from its first row. In the instance review tabs, a table matched to a master table counts as declared. The Excel download includes these tables either way

### Validation tables

When instance checks are available in the schema, validation tables are automatically included:

- **Purpose**: Display data validation results and constraints
- **Group**: All validation tables are grouped under "Validations"
- **Features**:
  - Automatic filtering to show only tables with data
  - Read-only display of validation results
  - Integration with execution data checks

### Custom dashboards

Applications can define custom dashboards for input data visualization:

- **Configuration**: Defined in `src/app/config.ts` under `instanceDashboardPages`
- **Purpose**: Provide visual insights into input data

### Automatic dashboards

The application includes an automatic dashboard system that intelligently generates visualizations based on table data patterns:

- **Automatic widget generation**: Creates KPIs, line charts, bar charts, pie charts, area charts, and maps based on detected data patterns
- **Pattern detection**: Automatically analyzes numeric, categorical, date, and coordinate columns
- **Integration**: Widgets display alongside tables in a responsive 70/30 layout
- **Custom widgets**: Supports adding custom components per table alongside auto-generated widgets
- **Configuration**: Controlled via `enableAutoInstanceDashboard` and `tableDashboards` in `src/app/config.ts`

For detailed documentation on automatic dashboards, including configuration options, widget types, and customization, see [Automatic Dashboards Documentation](docs/AUTO_DASHBOARDS_README.md).

## Results section

The results section appears only when an execution is loaded and displays solution data tables.

### Solution tables

- **Purpose**: Display optimization results and solution data
- **Data source**: Solution schema from the backend
- **Features**:
  - Dynamic table generation from solution schema
  - Read-only data display, unless the data of the execution can be edited (see
    [Editing the data of an execution](#editing-the-data-of-an-execution))
  - Export capabilities for result analysis

### Table organization

Solution tables follow the same organization principles as input data:

1. **Default grouping**: If no specific groups are defined, all tables are grouped under "Output tables"
2. **Custom grouping**: Tables can be organized into logical groups as defined in the schema
3. **Individual tables**: Each table can have its own dedicated view
4. **Hidden tables**: `"visible": false` hides a solution table the same way it hides an input table
5. **Tables without schema**: `showTablesWithoutSchema` applies to solution tables the same way it applies to input tables

### Validation tables

When solution checks are available in the schema, validation tables are automatically included:

- **Purpose**: Display solution validation results and quality metrics
- **Group**: All validation tables are grouped under "Validations"
- **Features**:
  - Automatic filtering to show only tables with data
  - Read-only display of validation results
  - Integration with execution data checks

### Custom dashboards

Applications can define custom dashboards for results visualization:

- **Configuration**: Defined in `src/app/config.ts` under `dashboardPages`
- **Purpose**: Provide visual insights into optimization results
- **Gating**: a page may declare `roles` and `schemas` (as app sections do) to show only to some roles or on some DAGs; its route in `dashboardRoutes` declares the same in `meta: { roles, schemas }`

### Automatic dashboards

The application includes an automatic dashboard system that intelligently generates visualizations based on table data patterns:

- **Automatic widget generation**: Creates KPIs, line charts, bar charts, pie charts, area charts, and maps based on detected data patterns
- **Pattern detection**: Automatically analyzes numeric, categorical, date, and coordinate columns
- **Integration**: Widgets display alongside tables in a responsive 70/30 layout
- **Custom widgets**: Supports adding custom components per table alongside auto-generated widgets
- **Configuration**: Controlled via `enableAutoSolutionDashboard` and `tableDashboards` in `src/app/config.ts`

For detailed documentation on automatic dashboards, including configuration options, widget types, and customization, see [Automatic Dashboards Documentation](docs/AUTO_DASHBOARDS_README.md).

## Editing the data of an execution

The input data and the results of a loaded execution can be edited as a spreadsheet (validation
tables and, in `'separate'` KPI mode, the raw KPI tables excepted). The edits stay pending, shared
between both sections, until the user reviews and saves them. What saving does depends on the DAG
(`composables/section-view/useExecutionEditing.ts`):

| The DAG has `replanning.exists: true` | `enableSolutionRecalculation` | Saving the edits |
| --- | --- | --- |
| Yes, and a premium module takes the edits | any | **Replanning**: the edits go to the module, which asks what to do with them |
| No | `true` | **Recalculation**: `RelaunchDialog` asks for a name, and the module relaunches the edits as a new execution with its KPIs recalculated (`runSolutionRecalculation`) |
| No | `false` | The tables of the execution are read-only |

### The `replanning` block of the frontend config

`GET /external/frontend-config/` can carry a `replanning` block, indexed by DAG like the others:

```json
{
  "replanning": {
    "planning_a": {
      "exists": true,
      "actions": ["none", "recalculate_kpis", "rerun"],
      "default_action": "recalculate_kpis",
      "solution_target": "instance",
      "republish": true
    }
  }
}
```

| Attribute | What it is |
| --- | --- |
| `exists` | Whether the DAG uses the flow. With `true`, the tables of a loaded execution are editable and saving hands the edits over |
| `actions` | What the user's role may do with the edits: `none` (only save), `recalculate_kpis` (save and run the checks and KPIs, without solving), `rerun` (save and solve the model again). Unknown values are left out; without any action the flow is off for the user |
| `default_action` | The action picked when the dialog opens. Outside `actions`, the first action |
| `solution_target` | Where the edited solution goes when the model runs again: `solution` (default), or `instance`, as instance tables with the same names (the instance schema declares them) |
| `republish` | Whether a published execution can be republished with the edits (`true`), or the edits always go to a new execution |

`utils/replanning.ts` reads it: `replanningSettingsOf(frontendConfig, schema)` gives the actions,
the default action, the solution target and `republish`, or `null` when the DAG does not use the
flow.

### Handing the edits over

The core does not run the replanning: it applies the pending edits to a copy of the instance and
the solution of the execution and calls `replanExecutionEdits` of the recalculation controller
(`RecalculationController`, `types/recalculation.ts`) with an `ExecutionEditsPayload`: the
execution (`executionId`, `sourceName`, `executionDescription`, `executionConfig`), the edited
`instanceData` (with its `__metadata__`) and `solutionData`, a proposed `executionName`, the
`summary` of what changed, and, with ETL metadata review, the data before the edits and the edited
tables and parameters. The call resolves `true` once the user has decided (the edits leave the
screen) and `false` when the user cancels (they stay pending). Without a module that provides
`replanExecutionEdits`, the block changes nothing.

`ExecutionRepository` has the calls a module needs for it besides creating executions:
`updateExecution(id, { data, instance_id })` (`PUT` on the DAG's `put_detail`) and
`relaunchExecution(id, config, schema)` (`POST /execution/{id}/relaunch/`).

## Several DAGs (optional)

For applications that serve more than one model. It is off unless configured: an application with
a single DAG in `schema` makes no extra request and shows exactly the same interface.

### Several DAGs in one application

> For the backend of such a deployment (which requests carry the active DAG, and how to answer
> them), see [docs/backend-several-dags.md](docs/backend-several-dags.md).

**Configuration.** List the DAGs in the same `schema` setting, separated by commas; the first is
the DAG the deployment opens with:

```env
VITE_APP_SCHEMA=planning_dag,stock_dag
```

or, in `values.json`, `"schema": "planning_dag,stock_dag"` (an array works too). A `schema` with a
single name is a single-DAG deployment, so existing deployments need no change, and the build and
runtime pipelines that already pass `VITE_APP_SCHEMA` / `schema` carry the list as it is. Labels for
the module selector go in `src/app/config.ts` (`schemaLabels`, by DAG name: literal text or an i18n
key):

```ts
schemaLabels: { planning_dag: 'Planning', stock_dag: 'Stock' },
```

**Which DAG each user enters.** After the login the core asks Cornflow which DAGs the user may use
(`GET /schema/`, from Cornflow's DAG permissions) and keeps those listed in `schema`:

| DAGs granted | What the user sees |
| --- | --- |
| One | The application on that DAG, with no selector |
| Several | The header of the side menu is the module selector. The session starts on the DAG picked earlier in the session, else `schema`, else the first granted |
| None | A message saying the user has no access to any module |

⚠️ **The backend decides.** Cornflow grants every DAG to every user unless the deployment runs with
`OPEN_DEPLOYMENT=0` and the users have their DAG permissions; only then does `GET /schema/` tell
users apart, and only then does Cornflow refuse to create instances or executions of a DAG the user
does not have. The interface follows what the backend says; it is not what keeps users out.

**Switching.** Picking another DAG does not reload the page. The core closes the loaded executions,
the selection and the historical KPIs, applies the settings of the new DAG (see below), reloads the
schema and its instance and solution tables, and reloads the views. If executions are open, or an
execution is being created, it asks first. The user stays on the view on screen when the new DAG has
it, and goes to the default view (the new DAG's `defaultView`) when it does not: views of the
selected execution (input data, results, dashboards and app sections with
`requiresSelectedExecution`), routes gated to other DAGs, and master-data tables, groups or section
sub-sections the new DAG lacks.

**Per-DAG navigation.** App sections, dashboard pages, frontend-automation section sub-sections and
their routes may declare `schemas` (see [App-specific sections](#app-specific-sections-appsections),
[Custom dashboards](#custom-dashboards) and
[Frontend-automation section subsections](#frontend-automation-section-subsections-frontendautomationsectionsubsections)),
and master-data tables already declare theirs. The drawer and the router follow the active DAG.

**Settings per DAG.** By default every DAG works with the `parameters` of `src/app/config.ts`. When
the DAGs do not all work the same way (one replans after master-data edits and another does not, one
loads its instance through the ETL backend…), give each one its own settings in
`core.schemaOverrides`, by DAG name:

```ts
core: {
  parameters: { /* the settings of every DAG */ },
  schemaOverrides: {
    stock_dag: {
      parameters: {
        enableRecalculationOnMasterEdit: false,
        etl: { useEtlBackend: true },
        defaultView: 'project-execution',
        createExecution: { component: () => import('@/app/views/StockLauncherView.vue') },
      },
      dashboardLayout: [ /* the custom dashboards of this DAG */ ],
    },
  },
},
```

- The settings of a DAG are the app's `parameters` with its `parameters` on top. Plain objects merge
  key by key (`etl: { useEtlBackend: true }` keeps the rest of `etl`); arrays and any other value
  replace the app's. A DAG without an entry works with the app's `parameters`.
- `dashboardLayout` and `instanceDashboardLayout` replace the app's layouts on that DAG.
- `createExecution.component` gives the DAG a create-execution flow of its own; the other DAGs keep
  the app's flow, or core's page (see
  [docs/create-execution-flows.md](docs/create-execution-flows.md)). Switching DAG mounts the flow
  of the new DAG.
- `valuesJsonPath`, `schemaLabels`, `enableRolesManagement`, `allowEditRoles`,
  `showOpenIdUsername`, `enableDarkMode` and `enablePersonalTokens` apply to the whole application: a DAG entry cannot set
  them. A key the app's
  `parameters` does not declare is ignored too. Both log a console warning naming the DAG.
- The schema config in Cornflow still sets the solver and the config fields on top of the DAG's
  settings, as it does for a single DAG.
- The settings apply when the session enters a DAG: after the login and on every switch. The core
  reads them through the store, so the drawer, the views and the premium modules
  (`ctx.getConfig()`) follow a switch.
- The Instance, Solution and Experiment classes are shared by every DAG. Logic that differs per DAG
  in them reads the active DAG (`useGeneralStore().getSchemaName`).

The side menu shows the active DAG beside the application name, with its label from
`schemaLabels`; folded, the app's icon carries its initial.

### Module selector and top bar

For a user who may switch DAG, the line under the logo in the side menu (the app name and the
active DAG) is the module selector: it lists the DAGs, the active one checked. Picking another switches at
once, unless the switch would discard work (executions open in tabs, or an execution being created):
then it asks first. After the switch, a view the new DAG doesn't have is left for its default view.
The logic is in `composables/navigation/useSchemaSwitch.ts`.

The top of the layout is a fixed stack, in this order: the top bar, the staging notice and the
global banners of premium modules (`app-banners`), which keep their own `position: fixed` and land
below the other two. The views start below the whole stack. The top bar is a light band tinted with
the app's primary colour and only shows while it has something in it: what premium modules mount
with the `app-top-bar` slot of `globalComponents`. Premium modules also get:

- an `onActiveSchemaChanged(schema, ctx)` hook, to reset what they keep per DAG;
- `ctx.getActiveSchema()` in the extension context;
- the active DAG's settings in `ctx.getConfig()` and `ctx.isFeatureEnabled()` (see
  [Settings per DAG](#several-dags-in-one-application)). Reads through the context are reactive, so
  a `computed` follows a switch; a module that reads `@/app/config` directly gets the app's
  settings, not the DAG's.

`ctx.getRoleNames()` reads the roles of the logged-in user from the store, so a component or drawer
entry gated by role (`isVisible`) shows as soon as the login loads the user.

## Technical implementation

### Schema processing

The application processes schemas through several layers:

1. **API Layer**: `SchemaRepository.ts` fetches schema data from backend
2. **Transformation**: `schemaUtils.ts` converts schemas to internal format
3. **Service Layer**: `FrontendAutomationService.ts` provides utility functions
4. **Component Layer**: `CoreDataTable.vue` renders the tables (through `SectionDataTable.vue` and `ExecutionDataView.vue`)
5. **View Layer**: `SectionView.vue` manages navigation and display

### Dynamic route generation

Routes are automatically generated based on schema definitions:

- **Individual tables**: `/configuration/{table-key}`
- **Grouped tables**: `/configuration/group/{group-name}`
- **Configuration section sub-sections**: `/configuration/section/{section-id}/{subsection-path}` (for custom views added via `frontendAutomationSectionSubsections` in `src/app/config.ts`)
- **Input data**: `/input-data/{table-key}` or `/input-data/group/{group-name}`
- **Results**: `/results/{table-key}` or `/results/group/{group-name}`

### App-specific sections (appSections)

Unlike `dashboardPages` / `instanceDashboardPages` (which add subsections inside Results and Input data), **app sections** define standalone top-level sections and optional subsections in the main navigation and router. They are built dynamically from `src/app/config.ts`:

- **Configuration**: In `createAppConfig()`, set the `appSections` array. Each entry has `path`, `name`, `titleKey`, `icon`, `component` (lazy import), and optional `subPages` with the same shape.
- **Gating**: optional `roles` (role names) and `schemas` (DAG names) show an entry only to users with one of those roles, and only while the session works on one of those DAGs. They gate the drawer entry and the route (the route goes to the forbidden page).
- **Router**: Routes are registered via `getAppSectionRoutes()` (used in `src/router/index.ts`).
- **Drawer**: Menu items are built from `getAppSections()` in `useDrawerSections.ts` (title resolved with i18n from `titleKey`).

Example: one section with one view (e.g. Agent), or multiple sections with subsections, without touching the router or drawer code.

### Frontend-automation section subsections (frontendAutomationSectionSubsections)

Custom sub-sections (e.g. dashboards) can be added **inside** a frontend-automation section (from `available_automations.sections`). Configure them in `src/app/config.ts` under `frontendAutomationSectionSubsections`: key = section id from the schema, value = array of sub-section definitions.

| Property    | Type     | Description                                                                            |
| ----------- | -------- | -------------------------------------------------------------------------------------- |
| `path`      | `string` | URL segment (e.g. `dashboard`). Full path: `/configuration/section/{sectionId}/{path}` |
| `name`      | `string` | Route/component name                                                                   |
| `titleKey`  | `string` | i18n key for the drawer label                                                          |
| `icon`      | `string` | Material Design icon (e.g. `mdi-view-dashboard`)                                       |
| `component` | function | Lazy-loaded Vue component: `() => import('@/app/views/...')`                           |
| `roles`     | `string[]` | Optional. Shown (drawer and view) only to users with one of these role names         |
| `schemas`   | `string[]` | Optional. Shown (drawer and view) only while the session works on one of these DAGs  |
| `beforeTables` | `boolean` | Optional. Listed before the section's tables in the drawer; otherwise after them     |

Premium modules add sub-sections with `sectionSubsections`, listed before the app's. See [Sub-sections within frontend-automation sections](#sub-sections-within-frontend-automation-sections) for a full example.

### State management

The application uses Pinia stores for state management:

- **General store**: Handles application-wide state
- **Table stores**: Manage individual table data and operations
- **Configuration stores**: Handle schema and configuration data

# Creating a new project

To create a new project based on this base project, follow these steps:

## 1. Copy the base project

Copy and paste all the code from this repository into your new repository.

## 2. Configuration guide

### Quick start

1. **Choose your setup method**: Environment variables (recommended for production) or JSON file (good for development)
2. **Set core values**: Backend URL, schema name, and authentication type
3. **Customize app settings**: Modify `src/app/config.ts` for UI preferences and features
4. **Test your setup**: Run `npm run dev` to verify configuration

### Configuration types (core concept)

The application uses a **two-layer configuration system** with clear separation of concerns:

#### External configuration (`src/config.ts`)

- **Purpose**: Values that must be configured externally without changing code
- **Source**: Environment variables or `values.json` (automatically detected)
- **Use for**: Backend URLs, authentication credentials, deployment settings
- **Contains**: Core application values, authentication settings, behavior flags

#### Internal configuration (`src/app/config.ts`)

- **Purpose**: Application-specific settings that are part of the codebase
- **Source**: Always defined in source code
- **Use for**: UI preferences, feature flags, dashboard layout, custom logic
- **Contains**: Component settings, execution steps, file processors, styling options

**Key principle**: External config is "what must be changed without touching code", internal config is "what is part of the application logic".

### Setup methods

#### Method 1: Environment variables (recommended)

Create a `.env` file (for local development only) or set environment variables on your server. The application automatically uses this method when `VITE_APP_SCHEMA` or `VITE_APP_BACKEND_URL` are detected.

```env
# Core configuration
VITE_APP_BACKEND_URL=https://your-backend-url
VITE_APP_SCHEMA=rostering                  # Several DAGs: comma-separated, the first is the default
VITE_APP_NAME=Rostering

# Application behavior
VITE_APP_EXTERNAL_APP=true                 # true/false (also accepts 1/0)
VITE_APP_IS_STAGING_ENVIRONMENT=false      # true/false (also accepts 1/0)
VITE_APP_USE_HASH_MODE=false               # true/false (also accepts 1/0)
VITE_APP_DEFAULT_LANGUAGE=en               # en, es, fr
VITE_APP_IS_DEVELOPER_MODE=false           # true/false (also accepts 1/0)

# Authentication configuration
VITE_APP_AUTH_TYPE=cornflow                # Options: cornflow, azure, cognito
VITE_APP_AUTH_CLIENT_ID=your-client-id
VITE_APP_AUTH_AUTHORITY=your-authority
VITE_APP_AUTH_REDIRECT_URI=your-redirect-uri
VITE_APP_AUTH_REGION=your-region
VITE_APP_AUTH_USER_POOL_ID=your-user-pool-id
VITE_APP_AUTH_DOMAIN=your-domain
VITE_APP_AUTH_PROVIDERS=google,microsoft   # For Cognito: comma-separated list
```

#### Method 2: JSON configuration

Copy `public/values.template.json` to `public/values.json` and configure your values (for local development only). For production, configure this json in an accesible path. Defined path by default is `/values.json` but this can be overwritten in `app/config.ts` with `valuesJsonPath`. The path is resolved against the page: `/values.json` points at the root of the host, and a relative `values.json` finds the file next to an app served under a sub-path (an app at `/app/` reads `/app/values.json`). Used automatically when no environment variables are detected.

```json
{
  "backend_url": "https://your-backend-url",
  "schema": "rostering",
  "name": "Rostering",
  "hasExternalApp": false,
  "isStagingEnvironment": false,
  "useHashMode": false,
  "defaultLanguage": "en",
  "isDeveloperMode": false,
  "auth_type": "cornflow",
  "cognito": {
    "region": "your-region",
    "user_pool_id": "your-user-pool-id",
    "client_id": "your-client-id",
    "domain": "your-domain",
    "providers": ["google", "microsoft"]
  },
  "azure": {
    "client_id": "your-client-id",
    "authority": "your-authority",
    "redirect_uri": "your-redirect-uri"
  }
}
```

#### Auto-detection logic

The application automatically chooses the configuration method:

1. **Environment variables detected** → Uses environment variables, ignores `values.json`
2. **No environment variables** → Loads from `values.json` or defined path

**For production**: Recomended environment variables for security and flexibility, but accepts json
**For development**: Hardcode values in your .env or values.json file. This can't be uploaded

### Configuration access in code

```typescript
// External configuration (from env/json)
import config from '@/config'
config.schema // ✅ Schema name
config.backend // ✅ Backend URL
config.isDeveloperMode // ✅ Developer mode flag
config.auth.type // ✅ Authentication type

// Internal configuration (from source code)
import internalConfig from '@/app/config'
internalConfig.getCore().parameters.showOpenIdUsername // ✅ UI preferences
internalConfig.getCore().parameters.solverConfig // ✅ App logic
```

### Internal app configuration (`src/app/config.ts`)

This file contains **internal application-specific configuration** that is part of the codebase and not configurable externally:

```typescript
{
  core: {
    Experiment: ExperimentRostering,
    Instance: InstanceRostering,
    Solution: SolutionRostering,
    parameters: {
      valuesJsonPath: '/values.json',

      showOpenIdUsername: false,
      showTablesWithoutSchema: true,
      showExtraProjectExecutionColumns: { ... },
      allowEditInstance: true,
      latestPlanConfig: { ... },
      sectionTitles: { ... },
      solverConfig: { ... },
      configFieldsConfig: { ... },
      executionSolvers: ['mip-gurobi'],
      configFields: [...],
      fileProcessors: { ... },
      instanceFileFormats: ['xlsx'],
      enableAutoInstanceDashboard: false,
      enableAutoSolutionDashboard: false,
      tableDashboards: { ... },
      executionStates: { ... },
      solutionStates: { ... },
    },
    schemaOverrides: {}, // Settings of each DAG when the app serves several (see "Settings per DAG")
  },
  dashboardPages: [],
  dashboardRoutes: [],
  dashboardLayout: [],
  instanceDashboardPages: [],
  instanceDashboardRoutes: [],
  instanceDashboardLayout: [],
  frontendAutomationSectionSubsections: {}, // Sub-sections inside schema-defined master data sections (e.g. dashboards). Key = section id from schema.
  appSections: [], // App-specific top-level sections and subsections (router + drawer built dynamically)
}
```

#### Internal configuration parameters reference

| Parameter                     | Type       | Description                                           |
| ----------------------------- | ---------- | ----------------------------------------------------- |
| `valuesJsonPath`              | `string`   | Path to the external JSON configuration file, resolved against the page (relative for apps under a sub-path) |
| `useEtlBackend`               | `boolean`  | Enable ETL backend integration                        |
| `showOpenIdUsername`          | `boolean`  | Display user full name and email from openId login    |
| `showTablesWithoutSchema`     | `boolean`  | List data tables the schema does not declare          |
| `allowEditInstance`           | `boolean`  | Allow users to edit instances from input data section |
| `enableAutoInstanceDashboard` | `boolean`  | Auto-generate dashboards for instance tables          |
| `enableAutoSolutionDashboard` | `boolean`  | Auto-generate dashboards for solution tables          |
| `enableMasterTableMatching`   | `boolean`  | Enable master table matching during instance review   |
| `enableDarkMode`              | `boolean`  | Users may switch to dark mode in their settings (see [Dark mode](#dark-mode)) |
| `enablePersonalTokens`        | `boolean`  | Users who sign in with Cornflow may generate a personal access token in their settings (default `true`; the server decides whether tokens are allowed) |
| `executionSolvers`            | `string[]` | List of available solvers for execution               |
| `instanceFileFormats`         | `string[]` | File extensions the instance upload accepts. Empty or absent means the default (`json`, `xlsx`, `csv`). |
| `executionFilters`            | `ExecutionFilter[]` | Filters of the execution history, fed by frontend-automation tables. Empty means date filters only. See [Execution history filters](#execution-history-filters-optional) |
| `executionSummary`            | `ExecutionSummaryResolver` \| `null` | The app's own summary of the loaded execution; `null` means the core's. See [Execution summary](#execution-summary) |
| `executionsListEndpoint`      | `{ path, isExternal }` \| `null` | Endpoint of the executions list; `null` means Cornflow's `GET /execution/`. The `get_list` the backend declares for a DAG comes first (see [Execution endpoints](#execution-endpoints-optional)) |
| `schemaLabels`                | `Record<string, string>` | Text of each DAG in the module selector, by DAG name. See [Several DAGs](#several-dags-in-one-application) |
| `executionDefaultView`        | `string` \| `null` | Page a loaded execution opens on (a route of the side menu, or `'results'` / `'input-data'`); `null` means the first page of its results. See [Default view of an execution](#default-view-of-an-execution) |
| `login`                       | `{ layout, subtitle, description }` | Sign-in page: `layout` is `'photo'` (default) or `'brand'`. See [Sign-in page](#sign-in-page) |

#### showExtraProjectExecutionColumns

Controls which columns are displayed in the execution history table.

| Property              | Type      | Description                       |
| --------------------- | --------- | --------------------------------- |
| `showUserName`        | `boolean` | Show the username column          |
| `showEndCreationDate` | `boolean` | Show the end creation date column |
| `showTimeLimit`       | `boolean` | Show the time limit column        |
| `showUserFullName`    | `boolean` | Show the user's full name column  |
| `showSolver`          | `boolean` | Show the solver column. Unlike the rest, it defaults to **shown**: only an explicit `false` hides it, so deployments with a single solver can drop a column that carries no information. |

#### latestPlanConfig

Configuration for the "Latest plan" feature. See [Latest plan documentation](#latest-plan-actual-plan) for details.

| Property           | Type      | Description                                                                                                                    |
| ------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `enableLatestPlan` | `boolean` | Master switch to enable/disable the feature (default: `true`). If `false`, disables the feature regardless of other conditions |
| `defaultView`      | `string`  | Route to redirect after login (`'history-execution'`, `'dashboard'`, `'input-data'`, `'results'`)                              |
| `showStarInTabBar` | `boolean` | Show star icon in tab bar for the latest plan                                                                                  |

#### sectionTitles

Customize navigation section titles using i18n keys. See [Custom section titles](#custom-section-titles) for details.

| Property     | Type             | Description                                                                |
| ------------ | ---------------- | -------------------------------------------------------------------------- |
| `masterData` | `string \| null` | Custom i18n key for master data section (default: `navigation.masterData`) |
| `inputData`  | `string \| null` | Custom i18n key for input data section (default: `navigation.inputData`)   |
| `results`    | `string \| null` | Custom i18n key for results section (default: `navigation.results`)        |

#### solverConfig

Controls the solver selection step. See [Solver step documentation](#solver-step-solverconfig) for details.

| Property         | Type      | Description                                      |
| ---------------- | --------- | ------------------------------------------------ |
| `showSolverStep` | `boolean` | Let the user pick the solver when creating an execution |
| `defaultSolver`  | `string`  | Solver used when it is not asked, and picked to start with |

#### configFieldsConfig

Controls the parameters of a new execution. See [Parameters: configFieldsConfig](#parameters-configfieldsconfig) for details.

| Property               | Type      | Description                                         |
| ---------------------- | --------- | --------------------------------------------------- |
| `showConfigFieldsStep` | `boolean` | Show the parameters when creating an execution      |
| `autoLoadValues`       | `boolean` | With them hidden, take their values from the instance or their default |

#### tableDashboards

Per-table dashboard configuration. See [Automatic Dashboards Documentation](docs/AUTO_DASHBOARDS_README.md) for details.

| Property   | Type     | Description                                 |
| ---------- | -------- | ------------------------------------------- |
| `instance` | `object` | Dashboard configuration for instance tables |
| `solution` | `object` | Dashboard configuration for solution tables |

#### executionStates / solutionStates

Maps status codes to display properties. Each state entry contains:

| Property     | Type     | Description                          |
| ------------ | -------- | ------------------------------------ |
| `color`      | `string` | Color identifier for the status chip |
| `messageKey` | `string` | i18n key for the tooltip message     |
| `codeKey`    | `string` | i18n key for the status label        |
| `icon`       | `string` | Optional `mdi-*` icon of the state   |

The colour gives the tone: `green` success, `orange` warning, `red` danger, `purple` primary,
`blue` info and `grey` neutral. Without `icon` each tone has its own. Running (`0`) and queued
(`-7`) executions look the same in every app, a spinner and a clock, whatever their colour.

## 2.2. App folder configuration

Inside the app folder, there are several changes that can be done to configurate your client project. This folder is meant to be for all customizations done for the client.

- `assets/logo`: This directory should contain the logo images for the application. The name should be the same as the default ones (logo.png and full_logo.png; company_logo.png, light on dark, for the `brand` sign-in page)
- `assets/login_background.png`: the background of the `photo` sign-in page (see [Sign-in page](#sign-in-page)).
- `app/assets/style/variables.css`: This file should define the main colors of the application. Mantain the variable names and only change the colors. The core's design tokens and the Vuetify theme take their colours from these variables (see [Design tokens](#design-tokens)).
- `models`: This directory should define the instance, solution, experiment, and execution models for the application. It always extends the main classes but methods can be overwritten.
- `views`: This directory should contain all the custom views needed for the application.
- `components`: This directory should contain any additional components that are not in the core components.
- `store/app.ts`: This file should define any additional store-specific configurations for the application.
- `plugins/locales`: One optional file per language (`<code>.ts`, e.g. `en.ts`, `es.ts`, `fr.ts`) with the texts of the project's own keys. Only core languages are loaded: a file for a language that does not exist in the core is ignored (with a console warning). Only **new** keys can be added: a key that already exists in the core translations (`src/plugins/locales`) is discarded with a console warning, so core texts cannot be changed from the project. See [Internationalization configuration](#internationalization-configuration).

* Additionally, favicon can be replaced by a new one in public/favicon.png

5. **User manuals**: Place your user manual PDF files in the `public/manual` directory with the following naming convention:
   - `user_manual_en.pdf` for English
   - `user_manual_es.pdf` for Spanish
   - `user_manual_fr.pdf` for French

## Design tokens

`src/assets/styles/tokens.css` is the one source of colour, type, spacing, radii and shadows for the
core's components, which read the tokens instead of fixed values. `src/assets/styles/main.css`
imports it, so an application gets the tokens with the core's stylesheet. It also imports
`field.css`: the box of a form field (border, hover, focus, `is-invalid`, disabled), which
`CoreTextField`, `CoreSelect`, `CoreMultiSelect` and `CoreSearchInput` take with the `core-field`
class.

- **Colour** (`--color-primary`, `--color-success`, `--color-text`, `--color-surface`…) comes from
  the app's `variables.css` (`--primary`, `--success`, `--title`…). An application changes its
  palette there; a variable it does not declare falls back to the core's default.
- **Type**: `--font-sans`, `--font-mono`, sizes `--text-xs` to `--text-2xl`, and
  `--font-weight-regular|medium|bold`.
- **Spacing**: one base unit, `--spacing` (4px); sizes are its multiples,
  e.g. `calc(var(--spacing) * 4)`.
- **Radii** `--radius-sm` to `--radius-xl` and `--radius-full`; **shadows** `--shadow-sm|md|lg`.

The tokens are declared on `body`, where the app variables live. Their names follow Tailwind 4's
theme variables.

**Vuetify.** When the app starts, and on each change between light and dark, the Vuetify theme's
`primary` is set to the app's `--color-primary` (`applyTokensToTheme` in `src/plugins/vuetify.ts`),
so Vuetify components with `color="primary"` paint with the same colour as the core's own
components. A token written otherwise than in hex (a `color-mix`) is read as the colour the browser
computes; a token that is not a colour leaves the theme's default, with a console warning.

**Scrollbars.** `main.css` also imports `scrollbars.css`: every scrollbar of the app is thin and
rounded, with no arrow buttons and a transparent track, drawn with `--color-border-strong`
(`--color-text-subtle` under the pointer), so it follows dark mode. Its width is
`--scrollbar-size` (8px), declared on `:root` because the page's own scrollbar belongs to `html`;
an app changes it there. A component must not set `scrollbar-width` or `scrollbar-color` itself:
Chrome then ignores these rules on that element and draws the platform's scrollbar.

### Dark mode

With `enableDarkMode` in the app's parameters, each user picks light, dark or the system's in their
settings ("Appearance"); the choice stays in the browser (`plugins/theme.ts`). Dark puts
`data-theme="dark"` on `body`, which swaps the colour tokens for dark ones (`tokens.css`), and
switches Vuetify to its dark theme.

- The dark tokens keep the app's palette: the primary and the tones are lightened so they read on
  dark surfaces, and their soft backgrounds and borders mix with the surface instead of white.
- The app variables that older screens read directly (`--title`, `--subtitle`, `--background`…)
  are dark too. `--primary` is the app's own: a screen that paints text with it, instead of
  `--color-primary`, keeps the darker colour.
- The flag is off by default, and applies to the whole application (a DAG cannot set it): turn it
  on once the app's own screens and dashboards read well on dark surfaces. The catalog has a
  light/dark switch to review the core's components in both.

**Catalog.** `npm run catalog` opens the component catalog (`dev/catalog/`): the tokens and every
core component with its variants and states. It is a development page and is not part of the
package. Every component styled with the tokens has a block there that names it
(`tests/unit/core/catalog.spec.ts` checks it), so a new component comes with its block.

### Core components

The core's own components live in `src/components/core/` and are written without Vuetify: they
take their look from the tokens, with the styles inside each component.

| Component | What it is |
| --- | --- |
| `CoreIcon`, `CoreSpinner` | A Material Design Icons glyph (`mdi-*`); a loading ring |
| `CoreButton` | Filled, outlined, text and icon buttons, in five sizes, with `loading` |
| `CoreTextField`, `CoreSelect` | A text box (text, numbers, dates, times, passwords, several lines) and a dropdown, in three sizes |
| `CoreCheckbox`, `CoreSwitch` | A checkbox (with an indeterminate state) and an on/off switch |
| `CoreSegmentedControl` | Joined buttons where one is picked, to switch views or modes |
| `CoreRadioGroup` | A list of options where one is picked, each with a line that explains it |
| `CoreMultiSelect` | A dropdown to pick several options, with a search box when the list is long |
| `CoreBadge` | A short status or tag, as a pill or a dot, in a tone |
| `CoreAlert` | A message inside the page (error, warning, info, success) with an optional action |
| `CoreEmptyState`, `CoreSkeleton`, `CoreProgressBar` | Empty and loading states, progress |
| `CoreDescriptionList`, `CoreTimeline` | Label/value pairs; the steps of a process |
| `CorePopover`, `CorePopoverPanel`, `CoreMenu` | A floating panel and the list inside it |
| `CoreDialog`, `table/CoreConfirmDialog` | A modal dialog; a confirmation |
| `CoreHoverCard` | A preview that opens when the pointer rests on its trigger |
| `CoreSnackbar` | The app's toast (`showSnackbar`) |
| `table/CoreSearchInput`, `filters/*` | The search box and the filter chips |
| `CoreTitleView` | The title of a view, with an `actions` slot |

### Dashboard components

The pieces a dashboard page is built from take the page's data (series, categories,
thresholds, events, bars) rather than chart options, and follow the app's colours and the dark
mode:

| Component | What it is |
| --- | --- |
| `CoreKpiRow`, `CoreKpiTile` | Headline figures with their delta against a comparison, their trend and a sparkline |
| `CoreStat`, `CoreStatusBanner` | A figure and its label; the verdict of the page with its figures |
| `CoreBarChart`, `CoreLineChart` | Columns and lines, with reference lines, bands, markers and a dashed comparison series |
| `CoreDonut`, `CoreShareBar`, `CoreGauge` | A whole split into parts; one figure against its range |
| `CoreHeatmap`, `CoreFigureGrid` | Values by row and column, shaded or as figures |
| `CoreSparkline`, `CoreChartLegend` | A small trend line; a legend shared by several charts |
| `CoreMap` | A map of layers, one item picked with its detail, base maps, full screen and an area to filter by |
| `CoreMapPoints`, `CoreMapRoutes`, `CoreMapAreas`, `CoreMapHeat` | Its layers: pins and clusters, routes with direction and progress, areas coloured by a figure, heat |
| `CoreCalendar` | Events by month or by week |
| `CoreGantt` | Rows on a timeline with their bars, progress, inner parts, markers and the line of now |
| `CoreDatePicker`, `CoreCalendarMonth` | A field to pick a day or a period; the month calendar it opens |
| `CoreFilterBar`, `useDashboardFilters` | The page's filters declared as data, with their defaults, the rows they leave and the URL |
| `CoreCard` | The block around a chart, with its loading, error and empty states |
| `CoreChart`, `useChartTheme` | Any other ApexCharts chart, in the same colours |

How to use them in a page: [docs/dashboard-components.md](docs/dashboard-components.md).

### Data tables

Every table of data (master data, the input data and results of an execution, the review of a new
execution and the checks) is a `CoreDataTable` (`src/components/core/data-table/`):

| Piece | What it is |
| --- | --- |
| `CoreDataTable` | The card: tabs and source bar (slots), toolbar, grid, footer with the row count and the pending changes, the selection bar and the bulk dialogs |
| `CoreDataGrid`, `DataGridEditor` | The grid: only the visible rows are drawn; sort, resize and fit columns, density, first column fixed; a cell is picked with a click or the arrows and edited with Enter, F2, a double click or by typing; Delete empties it |
| `DataTableTabs` | The tables of a group, with their row count, pending changes, check level, master comparison and data origin |
| `filters/ConditionFilterChip` | A column filter as a chip, always visible, with an editor by type |
| `PendingChangesPanel` | The review of the pending changes beside the table, expandable to a dialog where the values can be corrected |
| `BulkEditDialog`, `BulkUploadDialog`, `RelaunchDialog` | Set fields in the selected rows; upload a file (modes, progress); launch an edited execution as a new one |
| `TableSourceStrip`, `DataComparisonDialog` | Data origin and master-table comparison of a table |
| `ParametersTable`, `MessageList` | A table of one record as a list of its fields; a check that only returns sentences |

The table shows and edits; the screen owns the data. It gets the rows already filtered and in order
and is told the search, the filters, the order and the selection (`v-model`), so a table can filter
on the server or in the browser. `useDataTableRows` filters, searches and sorts rows held in the
browser; `useDataTableChanges` and `pendingChangeGroups` connect a table and the review to the
pending changes (`useTableChanges`). The model (`DataColumn`, `DataFilter`…) is in `types.ts`, the
formatting and parsing of values in `utils/dataTable.ts`.

A table of one record (the parameters of the master data or of an instance) shows as a list of its
fields. A yes/no column whose property in the table schema has `"pinsRow": true` pins its row: it
shows as a switch, and the rows where it is on are highlighted. The catalog has every piece ("Data
tables").

The create-execution screen has blocks of its own in `src/components/create-execution/` (the data
card, the launch panel, the checks, the parameters…), built with the `Core*` components and fed by
`useExecutionDraft`; an app composes them into a flow of its own - see
[docs/create-execution-flows.md](docs/create-execution-flows.md).

Overlays (popover, menu, dialog, hover card) are built on [Reka UI](https://reka-ui.com), which
gives focus handling, keyboard and ARIA without styles. The views use the `Core*` components, not
Reka directly.

Tones (`neutral`, `primary`, `info`, `success`, `warning`, `danger`) have four tokens each:
`--color-<tone>` and its `-soft`, `-border` and `-strong` variants (see `tokens.css`). The class
`core-tone--<tone>` (`tone.css`, imported by `main.css`) gives an element and what it holds the
tone's colours as `--tone`, `--tone-soft`, `--tone-strong` and `--tone-border`; `CoreAlert`,
`CoreBadge`, `CoreButton`, `CoreProgressBar` and `CoreTimeline` paint with them. Overlays sit
above Vuetify's with `--z-popover`, `--z-dialog` and `--z-toast`. A popover, menu or hover card
opened from inside a `CoreDialog` goes over it, on `--z-dialog-popover` (`composables/overlayLayer.ts`).
The execution tab bar at the foot of the window is `--bottom-bar-height` tall, as is the side
menu's user row beside it; an app view that fills the window leaves it free:
`height: calc(100vh - var(--bottom-bar-height))`.

## 3. Important disclaimer

It's important not to edit any other file or folders. Only the folders, files and images just mentioned can be edited.

## Configuration reference

### Core parameters

| Parameter               | Description                   | Environment Variable              | JSON Key               | Values                           |
| ----------------------- | ----------------------------- | --------------------------------- | ---------------------- | -------------------------------- |
| **Backend URL**         | API server endpoint           | `VITE_APP_BACKEND_URL`            | `backend_url`          | URL string                       |
| **Schema**              | Application schema (DAG) name, or several comma-separated (see [Several DAGs](#several-dags-in-one-application)) | `VITE_APP_SCHEMA` | `schema` | String identifier, comma-separated list or array |
| **App Name**            | Application display name      | `VITE_APP_NAME`                   | `name`                 | String                           |
| **Hash Mode**           | Router mode (hash vs history) | `VITE_APP_USE_HASH_MODE`          | `useHashMode`          | `true`/`false` (accepts `1`/`0`) |
| **Default Language**    | UI language                   | `VITE_APP_DEFAULT_LANGUAGE`       | `defaultLanguage`      | A visible core language (`en`, `es`, `fr`) |
| **Developer Mode**      | Enable dev features           | `VITE_APP_IS_DEVELOPER_MODE`      | `isDeveloperMode`      | `true`/`false` (accepts `1`/`0`) |
| **External App**        | API URL prefix mode           | `VITE_APP_EXTERNAL_APP`           | `hasExternalApp`       | `true`/`false` (accepts `1`/`0`) |
| **Staging Environment** | Show staging banner           | `VITE_APP_IS_STAGING_ENVIRONMENT` | `isStagingEnvironment` | `true`/`false` (accepts `1`/`0`) |

### Authentication parameters

| Parameter           | Description             | Environment Variable         | JSON Key       | Values                         |
| ------------------- | ----------------------- | ---------------------------- | -------------- | ------------------------------ |
| **Auth Type**       | Authentication method   | `VITE_APP_AUTH_TYPE`         | `auth_type`    | `cornflow`, `azure`, `cognito` |
| **Client ID**       | OAuth client identifier | `VITE_APP_AUTH_CLIENT_ID`    | `client_id`    | String                         |
| **Authority**       | Azure authority URL     | `VITE_APP_AUTH_AUTHORITY`    | `authority`    | URL string                     |
| **Redirect URI**    | OAuth redirect URL      | `VITE_APP_AUTH_REDIRECT_URI` | `redirect_uri` | URL string                     |
| **Region**          | AWS Cognito region      | `VITE_APP_AUTH_REGION`       | `region`       | AWS region code                |
| **User Pool ID**    | Cognito user pool       | `VITE_APP_AUTH_USER_POOL_ID` | `user_pool_id` | Pool identifier                |
| **Domain**          | Cognito domain          | `VITE_APP_AUTH_DOMAIN`       | `domain`       | Domain string                  |
| **OAuth Providers** | Enabled OAuth providers | `VITE_APP_AUTH_PROVIDERS`    | `providers`    | Comma-separated / Array        |

### Parameter details

#### Boolean values

All boolean parameters accept multiple formats for flexibility:

- **Recommended**: `true` or `false` (case-insensitive)
- **Legacy support**: `1` (true) or `0` (false)
- **Environment variables**: String values like `"true"`, `"false"`, `"1"`, `"0"`
- **JSON files**: Boolean values `true`/`false` or numbers `1`/`0`

The application automatically converts these formats to proper boolean values.

#### useHashMode

- **Purpose**: Controls routing mode
- **`true`**: Hash mode routing (URLs include `#`)
- **`false`**: HTML5 history mode (clean URLs)
- **Note**: Use hash mode if you can't configure server routing

#### isDeveloperMode

- **Purpose**: Turns on developer mode on the create-execution screen for this deployment (see
  [Developer mode](#developer-mode-isdevelopermode)), without rebuilding the app
- **`true`**: The launch offers "Upload a solution instead of resolving"
- **`false`**: Developer mode follows `isDeveloperMode` of the app config

#### hasExternalApp

- **Purpose**: Says whether the app has an external backend next to Cornflow
- **`true`**: Prefixes Cornflow requests with `/cornflow`, and asks the external backend
  `GET /external/frontend-config/` and `GET /external/frontend-automation/` after the login (see
  [Load filters](#load-filters-get-externalfrontend-config),
  [Execution endpoints](#execution-endpoints-optional) and
  [Frontend-automation system](#frontend-automation-system))
- **`false`**: Direct API requests, no frontend config and no master data: no load filters, and
  every execution is read from Cornflow

#### OAuth providers (Cognito only)

- **Supported**: `google` (the user pool's Google provider) and `microsoft` (its provider named `AzureAD`)
- **Format**: Comma-separated string or array
- **Behavior**: each sign-in button goes to its own provider; a button whose provider is not listed says so

## Advanced features

### Authentication

The application supports three authentication methods. The server must be properly configured for the chosen method.

#### Cornflow authentication (default)

```env
VITE_APP_AUTH_TYPE=cornflow
```

Cornflow's own sign-in, with what a Cornflow server with the security hardening asks of the client.
A server without it answers with none of these, and the app signs in as with a username and password
only.

- **Session**: the login gives a short-lived access token and a refresh token. When a request finds
  the access token expired (a 401, or a 400 whose error is about the token), the Api client
  (`ApiClient.renewSession`) exchanges the refresh token at `POST /token/refresh/` and sends the
  request again, once; requests that find it expired at the same time share one renewal, and a
  request that finds it already renewed by another one is just sent again. When the refresh token is
  no longer accepted (inactivity, the absolute cap, a password change), the session ends and the app
  goes to the sign-in. Logging out closes the session on the server too (`POST /logout/`). Service
  users and servers with refresh tokens off get no refresh token.
- **Back to the page after a forced sign-in**: when the session ends, the page being shown (path and
  query) is kept for the tab, and the next sign-in, with Cornflow or a single sign-on provider, goes
  back to it once instead of the home page (`utils/returnTo`). Only pages of the app are followed: an
  absolute URL, a `//host` and the sign-in and sign-out pages are ignored. Logging out forgets it.
- **Two-factor authentication**: a user who has it is asked for the code of their authenticator app,
  or one of their backup codes, after the password. When the server requires it (`MFA_REQUIRED=1`)
  and the user has none yet, the sign-in goes through the enrollment first: a QR code (and its
  secret, to type it in), the first code, and the one-time backup codes. The enrollment uses a
  temporary token that is dropped if the user goes back.
- **Password that must change**: when the password has expired, was reset by an administrator or
  belongs to a newly provisioned account, the server answers 403 (`password_rotation`) on every
  endpoint but the profile ones. The app takes the user to their settings, says why, and keeps them
  there until the password is changed.
- **Password recovery**: "Forgot your password?" on the sign-in asks for an e-mail, and the server
  sends a link to `/reset-password?token=…` (the server's `CORNFLOW_UI_URL` must point at the app).
  The page takes the token out of the address at once and asks for the new password twice. The
  answer never says whether the e-mail belongs to an account.
- **Refusals**: too many attempts from one address (429) and an account locked after too many
  failed attempts (only a platform administrator unlocks it) say so, instead of "wrong credentials".
- After the sign-in, a notice says when the previous one was.

##### Password policy

The password forms (user settings and the reset page) tick Cornflow's policy as the user types
(`utils/passwordPolicy.ts`, `composables/usePasswordPolicy.ts`): at least 12 characters; upper and
lower case letters, a digit and a special character; no spaces; no runs of 6 or more digits (such
as dates); and hard to guess, scored with zxcvbn against common passwords and keyboard patterns (3
or more out of 4, the server's threshold). The zxcvbn dictionaries load the first time a form
needs them. The server has the last word: it also rejects the user's personal data and their last
passwords, and the form shows its reason.

#### Azure OpenID authentication

```env
VITE_APP_AUTH_TYPE=azure
VITE_APP_AUTH_CLIENT_ID=your_azure_client_id
VITE_APP_AUTH_AUTHORITY=your_azure_authority
VITE_APP_AUTH_REDIRECT_URI=your-redirect-uri
```

#### AWS Cognito authentication

```env
VITE_APP_AUTH_TYPE=cognito
VITE_APP_AUTH_CLIENT_ID=your_cognito_client_id
VITE_APP_AUTH_REGION=your_cognito_region
VITE_APP_AUTH_USER_POOL_ID=your_cognito_user_pool_id
VITE_APP_AUTH_DOMAIN=your_cognito_domain
VITE_APP_AUTH_PROVIDERS=google,microsoft
```

#### Sign-in page

The sign-in page has two layouts, picked with `login.layout` in the app config (`core.parameters`):

| `layout` | What it shows |
| --- | --- |
| `photo` (default) | `assets/login_background.png` fills the window. The form sits on a white card on the right; the app's full logo (`full_logo.png`) and the product mark sit on a small card at the bottom left |
| `brand` | A panel in the app's primary colour on the left, with the company logo (`company_logo.png`, shown in white), the app name and `login.description`; the form on the right |

```ts
parameters: {
  login: {
    layout: 'brand',
    subtitle: 'login.subtitle', // under the title; an i18n key or the text itself
    description: 'login.description', // brand layout only; an i18n key or the text itself
  },
}
```

- The title is the app name (`VITE_APP_NAME` / `name`), its first word in bold.
- Without `subtitle` the page says "Sign in to continue."; without `description` the brand panel
  shows none.
- The form always signs in against Cornflow, with the two-factor steps and the password recovery
  request of [Cornflow authentication](#cornflow-authentication-default). The Microsoft and Google
  buttons are always there and go through the deployment's external auth (Azure, or Cognito with
  `VITE_APP_AUTH_PROVIDERS`); on a deployment without them configured, picking one says so.
- Under the form, a notice that access is for authorised people only and may be monitored.
- The footer offers the app's languages (`languages` in the app config) when it has more than one.
- **Location**: `components/SignInLanding.vue` (the layouts), `components/sign-in/SignInForm.vue`,
  `components/sign-in/SignInLanguages.vue` and `composables/sign-in/useSignIn.ts`; the reset page,
  `views/ResetPasswordView.vue`.

### Dashboard preferences

To save dashboard preferences for a single execution, including filters, checks, and date ranges, utilize the `setDashboardPreference` method from the `LoadedExecution.ts` class. Subsequently, retrieve these preferences using the `getDashboardPreference` method. The data type is custom, allowing for flexible usage as needed.

### Latest plan (Actual plan)

The `latest plan` feature provides context persistence, allowing users to automatically load a previously selected execution when accessing the application. This feature enables quick access to the most relevant plan without navigating through the execution history.

#### When the feature is available

The `latest plan` feature is **only available** when all conditions are met:

1. **`enableLatestPlan` is `true`** (or not set): The master switch in `src/app/config.ts` must not be explicitly set to `false`
2. **`hasExternalApp` is `true`**: The application must be configured with `VITE_APP_EXTERNAL_APP=true` (or `hasExternalApp: true` in `values.json`)
3. **Backend supports the endpoints**: The backend must implement the `/plan-latest/` and `/set-plan-latest/` endpoints

If any condition is not met, the feature is completely disabled:

- No banner notification is shown
- No floating action button appears
- No "Set as Current Plan" action in the execution table
- No automatic plan loading on login

#### Backend endpoints

The feature requires two backend endpoints:

1. **GET `/plan-latest/`**: Returns the current latest plan
   - Response: `{ execution_id: "string" }` or empty/404 if no plan is set
2. **POST `/set-plan-latest/`**: Sets an execution as the latest plan
   - Request body: `{ id_execution: "string" }`
   - Response: 200 OK on success

#### How it works

When the feature is available:

1. **On login**: After authentication, the system queries the `/plan-latest/` endpoint
2. **Automatic loading**: If a latest plan exists, all data (instance, solution, dashboards) is automatically loaded
3. **No plan notification**: If no latest plan is set, a persistent banner appears at the top of the page prompting the user to set one
4. **Manual management**: Users can set any finished execution as the latest plan from:
   - The execution history table (using the star icon action)
   - A floating action button when viewing an execution

#### Visual indicators

- **Execution history table**: The current latest plan is marked with a "Current" chip
- **Tab bar**: When configured, a star icon (★) appears next to the latest plan tab name
- **Floating action button**: Shows a star icon indicating the current plan status

#### Configuration options

In `src/app/config.ts`, you can customize the feature behavior:

```typescript
latestPlanConfig: {
  enableLatestPlan: true,           // Master switch: if false, disables the entire feature
  defaultView: 'history-execution', // Route to redirect after login with latest plan
  showStarInTabBar: true,           // Show star icon in MAppBarTab for latest plan
  showSetCurrentPlanFab: true,      // Show floating action button to set current plan
}
```

#### Behavior summary

| Configuration                                                  | Feature Status                              |
| -------------------------------------------------------------- | ------------------------------------------- |
| `enableLatestPlan: false`                                      | **Disabled** - Master switch overrides all  |
| `enableLatestPlan: true` + `hasExternalApp: false`             | **Disabled** - No latest plan functionality |
| `enableLatestPlan: true` + `hasExternalApp: true` + No backend | **Disabled** - Feature unavailable          |
| `enableLatestPlan: true` + `hasExternalApp: true` + Backend    | **Enabled** - Full functionality            |

### Custom section titles

The application allows customization of navigation section titles through i18n keys. This feature enables each application to define its own terminology for the main navigation sections.

#### Default section titles

The application has three main navigation sections with default titles:

| Section Key  | English Default      | Spanish Default         | French Default           |
| ------------ | -------------------- | ----------------------- | ------------------------ |
| `masterData` | Configuration tables | Tablas de configuración | Données de configuration |
| `inputData`  | Input data           | Datos de entrada        | Données d'entrée         |
| `results`    | Results              | Resultados              | Résultats                |

#### Customizing section titles

**Option 1: Using app-specific translations (recommended)**

Add custom translations in your app's locale files (`src/app/plugins/locales/*.ts`):

```typescript
// src/app/plugins/locales/en.ts
export default {
  sectionTitles: {
    masterData: 'Master Data', // Custom title for configuration
    inputData: 'Inputs', // Custom title for input data
    results: 'Outputs', // Custom title for results
  },
}

// src/app/plugins/locales/es.ts
export default {
  sectionTitles: {
    masterData: 'Datos Maestros',
    inputData: 'Entradas',
    results: 'Salidas',
  },
}
```

**Option 2: Using explicit configuration keys**

You can also point to specific translation keys in `src/app/config.ts`:

```typescript
parameters: {
  sectionTitles: {
    masterData: null,                    // Use default (navigation.masterData)
    inputData: 'myApp.nav.inputs',      // Use custom i18n key
    results: null,                       // Use default (navigation.results)
  },
}
```

#### Resolution order

The section title resolution follows this priority:

1. **Custom i18n key from config**: If `sectionTitles.<section>` in config points to a valid i18n key
2. **App-specific sectionTitles**: If `sectionTitles.<section>` exists in app translations (`src/app/plugins/locales/*.ts`)
3. **Default navigation key**: Falls back to `navigation.<section>` (base translations)

This allows for flexible customization while maintaining sensible defaults.

### Instance upload file formats

The instance upload accepts `json`, `xlsx` and `csv` by default. A deployment that only ever
receives one of them can narrow the list through `instanceFileFormats` in the core parameters
of `src/app/config.ts`:

```typescript
parameters: {
  // other parameters
  instanceFileFormats: ['xlsx'],
  // other parameters
}
```

The list drives the upload drop zone, which both validates what is dropped — by extension and
MIME type — and tells the user which formats are accepted. Narrowing it therefore also stops
the help text from advertising formats the project never uses.

Notes:

- Leaving it empty, or omitting it, keeps the default `json`, `xlsx`, `csv`.
- Entries are normalised, so `['.XLSX']` and `['xlsx']` are the same thing.
- Beyond the three defaults, `xls`, `xlsm` and `xlsb` can be opted into: the parser reads them,
  the default list just leaves them out.
- Anything the core cannot read is dropped with a console warning, and a list that ends up
  empty falls back to the default — a typo narrows nothing rather than blocking every upload.
- This setting only narrows. It cannot widen beyond what the core can parse, and it does not
  affect the master-table bulk upload or the developer-mode solution upload.
### Table column order

Every table and every export follows one rule, so the interface, the Excel download and the
frontend-automation tables cannot disagree:

1. **The schema's `order` decides, when it declares one.** It is the only list a backend
   writes for the express purpose of ordering columns, so it outranks everything else.
2. **Otherwise, with rows, the data decides.** Columns appear in the order of the keys of the
   first row, exactly as the backend sent them.
3. **Otherwise, `required` decides.** With no rows to read the order from, the schema is all
   there is, and `required` is then the only list in it whose order was written deliberately.

In every case the columns the leading list does not mention keep their relative order and
follow after it, so a table never shows fewer columns than its own export.

#### `order`

A list of column names, written by the backend in the instance, solution and
frontend-automation schemas:

```json
{
  "t_turnos": {
    "type": "array",
    "description": "...",
    "order": ["id_turno", "nombre", "hora_inicio"],
    "items": {
      "type": "object",
      "properties": { "nombre": {}, "id_turno": {}, "hora_inicio": {} },
      "required": ["id_turno"]
    }
  }
}
```

It is accepted both on the table, beside `description`, and inside `items`, beside
`properties` — those are different levels, and "next to `properties`" is ambiguous between
them. The inner one wins when both are present.

It **orders** columns; it does not select them. A partial `order` places the columns it names
and leaves the rest behind them, and a name no column answers to is ignored, so a stale
schema cannot add a phantom column.

A schema's `properties` order is **not** used for ordering. Nothing in JSON Schema makes that
order meaningful and backends often emit it alphabetically, so letting it reorder the columns
produced tables that disagreed with their own Excel download. `properties` still supplies each
column's metadata — title, type, `required`, `choices`, visibility — it just no longer decides
where the column goes.

A column present in the data but absent from the schema is shown: the export keeps it, so the
table has to as well. A column the schema declares but no row carries is not.

The single implementation is `resolveTableColumnOrder` in `src/utils/tableColumnOrder.ts`,
used by the instance/solution tables, the frontend-automation tables, the Excel builders
(main thread, worker and csv-zip) and the empty-sheet path. The module is dependency-free
because the Excel Web Worker imports it.

One exception, by design: `exportTableToExcel` — downloading one on-screen table — passes
`preferSchemaColumnOrder: true` with a schema synthesised from the table's visible columns.
There the order *is* the display order, which is itself produced by the rule above.

### Custom file processors

The application supports custom file processing for instances based on filename prefixes. This feature is useful when you need to handle files with special formats or structures before merging them with other files to create an instance.

#### Configuration

Custom file processing is entirely optional. By default, the system will merge all uploaded files without any special processing. If you don't need custom file processing, you can leave the `fileProcessors` object empty or omit it entirely.

If you do need custom processing for specific file types, add a `fileProcessors` object to the core parameters in `src/app/config.ts`:

```typescript
parameters: {
  // other parameters
  fileProcessors: {
    // Single processor for a prefix
    'mtrx': 'processMatrix',

    // Multiple processors for a prefix (applied in sequence)
    'config': ['processConfig', 'processCleanData'],

    // Special 'all' prefix to process all files regardless of their names
    'all': ['processCleanData', 'processBooleansFromStrings']
  },
  // other parameters
}
```

Each key in the `fileProcessors` object is a filename prefix that triggers special processing, and each value is either:

- A string with the name of a single processor method to use
- An array of processor method names to apply in sequence

The special prefix `'all'` can be used to apply processors to all files regardless of their names.

#### Implementation

The actual processing logic must be implemented in the `src/app/composables/useFileProcessors.ts` file. You need to add your processor methods to the `processors` object in this file.

Each processor method should:

1. Accept parameters: file, fileContent, extension, and schemas
2. Parse the file content based on its format (JSON, XLSX, or CSV)
3. Transform the data into a format that represents a part of the complete instance data
4. Return a new Instance object with this partial data that will later be merged with other files

When multiple processors are specified for a prefix (or for the 'all' prefix), they are applied in sequence, with each processor receiving the output of the previous one.

Important: The processor methods don't create the final, complete instance. Instead, they each process a specific part of the data needed for the complete instance. After all files are processed, the system will automatically merge all the processed parts to create the complete instance.

For example, in a scheduling application, one file might contain employee data, another might contain shift requirements, and a third might contain constraints. Each file would be processed separately and then merged to create the complete instance.

The system automatically detects files that match the configured prefixes and processes them using the corresponding methods before merging all the processed parts into the final instance. Files that don't match any configured prefix are processed using the standard method.

<a id="create-execution-configuration"></a>

### Create execution configuration

#### Flow: createExecution

- `component` (lazy component, optional): the app's own flow instead of core's page, e.g.
  `() => import('@/app/views/MyCreateExecutionView.vue')`. A DAG gets a flow of its own with
  `createExecution.component` in its entry of `schemaOverrides`, which takes precedence over this
  one on that DAG (see [Settings per DAG](#several-dags-in-one-application)).
- `proposeName` (function, optional): how the execution is named when its data is loaded; by
  default the first file's name, or "Data of <date>", followed by the load filters.

See [docs/create-execution-flows.md](docs/create-execution-flows.md) for building a flow of your own.

#### Solver: solverConfig

- `showSolverStep` (boolean): whether the user picks the solver: a choice under the parameters'
  "Advanced", shown only when there is more than one solver.
- `defaultSolver` (string): the solver used when it is not asked, and the one picked to start
  with. It goes in the execution config as `config.solver`.

#### Parameters: configFieldsConfig

- `showConfigFieldsStep` (boolean): whether the launch panel shows the parameters.
- `autoLoadValues` (boolean): with the parameters hidden, their values are settled from the loaded
  instance (fields with a `source`) or their default.

With the parameters shown, loading the data fills the fields that declare a `source` with the value
the loaded file has for them, and the user can still change it; those fields are tagged "From the
file". A field the file does not have keeps its value (its default, until the user types one).

The parameters to decide on (required, or without a default) come first and the ones
with a default are folded under "Advanced" with a summary of their values. Only the required ones
(the config schema's root `required`) stop the launch.

#### Parameters: configFields

Defines the configuration fields for execution parameters. Each field can have:

- `key` (string): Unique identifier for the field (used as config property).
- `title` (string): Translation key for the field label.
- `placeholder` (string): Translation key of the hint an empty number, date or text field shows (parameters and load filters). A key with no text shows none.
- `suffix` (string): Translation key for the field suffix (e.g., units).
- `type` ('number' | 'float' | 'boolean' | 'text' | 'date' | 'select'): Field type.
- `source` (string, optional): Table name in instance.data to get the value from (e.g., 'parameters').
- `param` (string, optional): Key or ID to look up in the source table/array.
- `lookupType` (string, optional): How to look up the value in the source. Supported:
  - 'arrayByValue': Looks for an object in the array where [lookupParam] === param, returns [lookupValue].
  - If null, searches directly as key[value] for source[param].
- `lookupParam` (string, optional, for arrayByValue): The property to match in the array (e.g., 'ID').
- `lookupValue` (string, optional, for arrayByValue): The property to return from the found object (e.g., 'value').
- `default` (any, optional): Default value if not found in the instance. It only fills a key that has no value yet, so it never overwrites an answer the user already gave or the config of the execution being edited.
- `options` (Array<{label: string, value: any}>, for select type): Options for select fields.
- `joinFrom` (string, from the schema): Set from `"join_from": "<table>.<column>"`. The field is a select whose options are the rows of that frontend-automation table. See [Selectors fed by frontend-automation tables](#selectors-fed-by-frontend-automation-tables).
- `required` (boolean, from the schema): Set when the config schema's root `required` lists the key. A required parameter or load filter that is empty stops the launch or the load.

**Fields derived from the backend schema.** Once the app has the schema from `GET /schema/<name>/`, `getExecutionConfigFromSchemaConfig` (in `schemaUtils.ts`) rebuilds `configFields` from `schema.config.properties`, so the backend schema is the source of truth for which fields exist and how they look. The fields `src/app/config.ts` declares with a `source` or a `default` say something the schema cannot (where this app reads the value, or what it sends when nothing else does), so `mergeAppConfigFields` keeps them on top: their properties win over those of the schema field with the same key, and they are kept even when the schema has no such property. The rest of the fields declared in `src/app/config.ts` give way to the schema. When a field with a `source` finds no value in the loaded instance, the browser console says so. The mapping:

| In the schema | Becomes |
| --- | --- |
| `type: 'boolean'` | `type: 'boolean'` |
| `type: 'number'` / `'integer'` | `type: 'number'` |
| `type: 'string'` | `type: 'text'` |
| `type: 'string'` + `format: 'date'` | `type: 'date'` (date input; the value stays a `YYYY-MM-DD` string, as the schema's `pattern` expects) |
| a non-empty `enum` | `type: 'select'` with its options |
| `join_from: '<table>.<column>'` | `type: 'select'` with the rows of that frontend-automation table as options |
| `default` | `default` |
| listed in the root `required` | `required: true` |

The `solver` and `msg` keys are skipped; `solver` drives the solver step instead.

<a id="load-filters-get-externalfrontend-config"></a>

#### Load filters (`GET /external/frontend-config/`)

Some values decide **which data the ETL brings in**, not how the model solves: the plant, the
dates, the weeks. They have to be answered before the load happens, because loading the instance
is what calls the ETL. The backend says which ones each DAG asks for in
`GET /external/frontend-config/`.

**The request.** After the login, with the user's token, when the app has an external backend
([hasExternalApp](#hasexternalapp)). One answer covers every DAG of the user, so a DAG switch reads
it again without asking. The same answer can say where the executions of each DAG are read from
(see [Execution endpoints](#execution-endpoints-optional)). Only the premium ETL module, which
brings data through an ETL, asks the load filters.

**The answer.** By DAG name (the `schema`); only the user's DAGs:

```json
{
  "etl": {
    "dag_1": {
      "exists": true,
      "query": {
        "type": "object",
        "properties": {
          "plant": {
            "type": "integer",
            "join_from": "plants.name",
            "title": { "en": "Plant", "es": "Planta", "fr": "Usine" }
          },
          "start_date": {
            "type": "string",
            "format": "date",
            "title": { "en": "Start date", "es": "Fecha de inicio", "fr": "Date de début" }
          },
          "total_weeks": {
            "type": "integer",
            "minimum": 1,
            "default": 3,
            "title": { "en": "Total weeks", "es": "Semanas totales", "fr": "Semaines totales" }
          },
          "products": {
            "type": "array",
            "items": { "type": "integer" },
            "join_from": "products.code",
            "title": { "en": "Products", "es": "Productos", "fr": "Produits" }
          }
        },
        "required": ["plant", "start_date", "total_weeks"]
      }
    },
    "dag_2": { "exists": false, "query": { "type": "object", "properties": {}, "required": [] } }
  }
}
```

- `exists` says whether the DAG has an ETL. The interface does not read it: whether the data can
  come from the database is the app's `etl.useEtlBackend` and `etl.enableLoadFromDb`.
- A DAG the answer leaves out, a 404 or any error of the endpoint mean the same: no load filters.
- `query` is a JSON schema. Every property is a load filter, read like a property of the config
  schema (see the mapping in [Parameters: configFields](#parameters-configfields)): `type`,
  `format`, `default`, `enum`, `items`, `join_from`. Root `required` makes a filter required.
- `title` is the label: one text per language (the active one, else `en`, else the key) or a plain
  text. Without `title`, `description` is used the same way.
- `in_config: "<key>"` (optional): the value also goes to the execution config under that key, so it
  reaches the data checks and the solve. Without it the value only goes to the ETL. A config
  parameter a load filter fills this way is not asked again among the parameters.

**Options from the database.** A filter with `join_from: "<table>.<column>"` is a select with one
option per row of that frontend-automation table: the text is the row's `<column>` and the value
sent is the row's `id`. With `"type": "array"` it is a select of several, and the ETL gets the list
as its items separated by commas (`3,7,12`). See
[Selectors fed by frontend-automation tables](#selectors-fed-by-frontend-automation-tables);
without frontend automation the select has no options.

**Where they are asked.** Before the data is brought, so they read as part of loading rather than
as a separate stage: the data card, while empty, shows them in a grid, above "Upload files" and "Get
data" when the database is offered, and in the drop zone otherwise (the ETL gets them with the files
too). Once loaded they become text in the card's header ("North plant · since 01/10/2026 · 4 tables ·
58 rows") and are changed with **Load filters**, which brings the data again.

Where the data comes from: files are always offered, and the database when `etl.useEtlBackend`
and `etl.enableLoadFromDb` are set (and the ETL module is enabled). Files picked together with
the database replace the tables with the same name and the database fills in the rest.

A relaunch has no load at all -- the instance already exists -- so it asks no load filters.

**What blocks what.** A missing required filter disables the **load** button ("Get data"), not the
launch: loading is the point of no return, and once the data is in, filtering it differently means
loading it again.

**Changing one after loading.** The loaded instance is kept -- throwing away a load over a
keystroke would be worse -- but the user is told the data was not brought with the new value:
"You changed the filters" in the data card and "Reload the data with the current filters" in
what is missing.

**Empty values.** A filter can be left blank on purpose when it is not required - that is how the
backend is told to resolve it itself. An empty value is never appended to the ETL form: a loose form
field cannot carry `null`, so leaving the key out is what says "not given".

**Where the values go.**

| Request | What it carries |
| --- | --- |
| `POST /external/etl/` | The load filters, as loose form fields in the body - one field per filter, not a JSON blob and not a query arg. Values are stringified, and an empty one is left out. The premium ETL module does the appending (and `?schema=` with `etl.sendSchema`). |
| `POST /data-check/instance/<id>/` | The DAG of the instance and the execution config, as `{ schema, config }`: the filters with `in_config` among the config. |
| `POST /execution/` | The execution config, unchanged. |

Implementation: `stores/general.ts` (`fetchFrontendConfig`, `getLoadFilterFields`),
`utils/frontendConfig.ts`, `schemaUtils.ts` (`getLoadFilterFields`, `pickLoadFilterValues`),
`useExecutionDraft.ts` (`loadFilterFields`, `filters`, `filtersChanged`), `ExecutionDataCard.vue`,
`LoadFiltersForm.vue`, `useInstanceProcessing.ts`.

#### Data checks: enableBlockAdvanceOnCheckErrors

The data checks run when the user asks (**Check**): the instance is stored, the checks run with the
DAG of that instance and the execution config (`POST /data-check/instance/<id>/` with
`{ schema, config }`) and the result shows one group per check table. A deployment closed to the DAGs
of each user rejects a data check without `schema`; the data-check KPIs of an execution
(`POST /data-check-kpis/execution/<id>/`, in the historical KPIs and when the execution files are
regenerated) send `{ schema }` with the DAG of that execution, read from its details
(`GET /execution/<id>/`, or the endpoint of [Execution endpoints](#execution-endpoints-optional)).
Editing the data afterwards marks them out of date. They are optional: launching without them only
shows a note. With `enableBlockAdvanceOnCheckErrors`, rows in a check table whose schema has
`is_warning: false` stop the launch until they are fixed.

#### Developer mode: isDeveloperMode

With `isDeveloperMode` the launch has a menu with "Upload a solution instead of resolving": the
execution is created without running the solver (`?run=0`) and gets the uploaded solution (JSON,
XLSX or CSV), checked against the solution schema.

It is on when `isDeveloperMode` is true in `src/app/config.ts` (every deployment of the app) or in
the deployment's `values.json` / `VITE_APP_IS_DEVELOPER_MODE` (that deployment only, e.g. pre).

#### Relaunching an execution: allowEditInstance

- `allowEditInstance` (boolean): adds "Create a new execution from the current input data" to the
  menu of the input data tables. It opens the create-execution screen with an editable copy of the
  selected execution's data, parameters and description, named after it ("Plan 42 · with
  changes").

#### Leaving half done

Leaving the page with something loaded or typed asks first: save a draft and leave, leave without
saving, or stay. The draft is kept in the browser (IndexedDB, one per DAG and user) and offered
when the user comes back. It keeps the data, the unapplied edits and, after an ETL load, the ETL
review with its origin switches, still to be sent to the backend.

## Router configuration

The application supports two routing modes controlled by the `useHashMode` configuration parameter:

### HTML5 history mode (default)

This is the default routing mode that creates clean URLs without the hash (#). It requires proper server configuration to handle the URLs correctly.

### Hash mode

If you're deploying in an environment where you don't have control over the server configuration or are experiencing issues with route handling, you can enable hash mode:

**Environment variable**: `VITE_APP_USE_HASH_MODE=1`
**JSON**: `"useHashMode": true`

When hash mode is enabled, all routes will include a hash (#) in the URL (e.g., `http://example.com/#/project-execution` instead of `http://example.com/project-execution`).

## Internationalization configuration

Languages are defined and translated **only in the core** (and in enterprise for its modules). A project can only choose which of them are shown; it cannot add languages nor change core translations.

Core languages (registry `CORE_LANGUAGES` in `src/plugins/languages.ts`):

- `'en'` - English (fallback language)
- `'es'` - Spanish
- `'fr'` - French
- `'pt'` - Portuguese (Portugal)

### Visible languages

In `src/app/config.ts`, `languages` sets the languages shown in the Settings selector, in that order:

```typescript
/**
 * Languages shown in the Settings selector (must exist in the core).
 * Empty or undefined: all core languages are shown.
 */
languages: ['en', 'es'] as string[],
```

- Empty or undefined: all core languages are shown.
- Codes that do not exist in the core are ignored, with a console warning.

### Default language

**Environment variable**: `VITE_APP_DEFAULT_LANGUAGE=es`
**JSON**: `"defaultLanguage": "es"`

The default language is used if it is among the visible languages. Otherwise, the first language of `languages` is used (or `en` if the list is empty) and a console warning is shown.

### Project texts

The project's own keys are translated in `src/app/plugins/locales/<code>.ts` (one optional file per core language). These files never contain core translations:

- A file whose code is not a core language is ignored, with a console warning.
- A key that already exists in the core is discarded, with a console warning. Only new keys are added.

> **Breaking change:** in previous versions, a project could override core texts from these files. Those overrides are now ignored; move any such text to a key of your own.

Enterprise module texts are merged afterwards (`applyPremiumLocales`), and project keys still take precedence over them.

### Adding a new language to the core

Example for German:

1. **Core:** create `src/plugins/locales/de.ts` with all the keys, including `$vuetify`. Add `{ code: 'de', labelKey: 'settings.german', dateLocale: 'de-DE', messages: de }` to `CORE_LANGUAGES` and the `settings.german` key to every language.
2. **Enterprise:** add the `de` translations to the `locales` of each module that has texts.
3. **Project:** add `'de'` to `languages` in `config.ts` and create `src/app/plugins/locales/de.ts` with the project's own keys.

A new language requires a new core release (and an enterprise release, if applicable).

## Values.json path configuration

When using JSON configuration (when no environment variables are detected), you can customize the path where the application looks for the `values.json` file:

**Environment variable**: `VITE_APP_VALUES_JSON_PATH=/config/values.json`

The default value is `/values.json`. The application will:

- For localhost: Use the path as-is (e.g., `/config/values.json`)
- For production: Prepend the hostname (e.g., `https://example.com/config/values.json`)

This is useful when you need to place the configuration file in a different location than the root of your domain.

# Unit testing

The application includes a comprehensive unit testing setup using Vitest and Vue Test Utils. Tests are organized in a specific structure to separate core functionality from application-specific tests.

## Test structure

Unit tests are located in the `tests/unit/` directory, which is organized as follows:

```
tests/unit/
├── core/           # Core tests (DO NOT MODIFY)
│   ├── components/ # Tests for core Vue components
│   ├── services/   # Tests for core services
│   ├── stores/     # Tests for Pinia stores
│   ├── repositories/ # Tests for data repositories
│   ├── views/      # Tests for core views
│   ├── setup.ts    # Test setup configuration
│   └── vuetify-setup.ts # Vuetify test configuration
└── app/            # Application-specific tests
    └── (your custom tests go here)
```

### Core tests (`tests/unit/core/`)

- **DO NOT MODIFY** these tests as they are part of the core framework
- Contains tests for all core functionality including:
  - Components (authentication, navigation, etc.)
  - Services (auth services, API clients, etc.)
  - Stores (Pinia state management)
  - Repositories (data access layer)
  - Views (core application views)

### App tests (`tests/unit/app/`)

- This is where you should add **your application-specific tests**
- Tests for custom components, services, and functionality specific to your client application
- Follow the same structure as core tests for consistency

## Running tests

The following npm scripts are available for testing:

```bash
# Run all tests
npm run test

# Run tests with coverage report
npm run test:coverage

# Run tests with UI interface
npm run test:ui

# Run tests in watch mode (development)
npm run test -- --watch
```

## Coverage reports

The test coverage is configured with the following thresholds:

- **Branches**: 80%
- **Functions**: 80%
- **Lines**: 80%
- **Statements**: 80%

Coverage reports are generated in multiple formats:

- **Text**: Console output
- **JSON**: Machine-readable format
- **HTML**: Visual report in `coverage/` directory

## Writing tests

When writing new tests for your application:

1. **Place tests in the correct location**:
   - Core functionality tests: `tests/unit/core/` (DO NOT MODIFY)
   - Your app tests: `tests/unit/app/`

2. **Follow naming conventions**:
   - Test files should end with `.spec.ts`
   - Use descriptive test names
   - Group related tests using `describe` blocks

3. **Use the provided setup**:
   - Tests automatically use the core setup files
   - Vuetify components are pre-configured
   - Common mocks and utilities are available

4. **Example test structure**:

```typescript
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import YourComponent from '@/app/components/YourComponent.vue'
import vuetify from '../../core/vuetify-setup'

describe('YourComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test('renders correctly', () => {
    const wrapper = mount(YourComponent, {
      global: {
        plugins: [vuetify],
      },
    })

    expect(wrapper.exists()).toBe(true)
  })
})
```

## Testing best practices

- **Isolation**: Each test should be independent and not rely on other tests
- **Mocking**: Mock external dependencies and API calls
- **Coverage**: Aim for high test coverage, especially for critical functionality
- **Clarity**: Write clear, descriptive test names and assertions
- **Maintenance**: Keep tests up to date with code changes

# Run the application in local

## Installing

- Install or update npm
- Install Nodejs
- Open your terminal
- Navigate to the project
- Run `npm install`

## Running

- Edit the `.env` file or `values.json` to add necessary configuration
- Run `npm run dev` to start a local development server
- A new tab will be opened in your browser
- Run `npm run catalog` to open the component catalog (see [Design tokens](#design-tokens))
