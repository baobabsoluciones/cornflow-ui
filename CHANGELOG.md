# Changelog

## [4.3.11] - 23-12-2026

### Added
- **Charts and KPI components for dashboards**  
  - `CoreKpiTile` and `CoreKpiRow`: headline figures with their delta against a comparison (green or red by which way is good), their trend and a sparkline
  - `CoreBarChart` and `CoreLineChart` take series, categories, reference lines, bands and markers (today, the frozen horizon) instead of ApexCharts options; a `comparison` series is drawn dashed, to read the plan against the published one; a click gives `select` with the category and the series
  - `CoreDonut`, `CoreShareBar`, `CoreGauge`, `CoreHeatmap` (sequential or around a midpoint), `CoreSparkline` and `CoreChartLegend`, whose entries hide and show their series
  - `CoreCard` takes `loading`, `error` (with "Try again" when the page listens to `retry`) and `empty`
  - A chart draws again, with its animation, only when the content of its options changes; props written inline, which give new objects with the same content on every render, only hand it their functions
  - Guide for applications in `docs/dashboard-components.md`; every piece is in the catalog ("Charts and KPIs")
  *Contributors:* [@HelenaCA](#)  

- **Maps and filters for dashboards**  
  - `CoreMap`: places and routes on OpenStreetMap tiles in the app's colours, one of them picked (`v-model:selected`) with its detail over the map, a legend, a view that fits what is drawn and dark tiles in dark mode
  - `CoreFilterBar`: the page's filters declared as data (`select`, `multi`, `dateRange` with presets, `segmented`, `search`), with "Reset" back to their defaults
  - `useDashboardFilters`: keeps the filters' values, filters rows held in the browser and can keep the filters in the URL
  *Contributors:* [@HelenaCA](#)  

- **Map layers**  
  - `CoreMap` holds layers drawn from the bottom up: `CoreMapAreas` (polygons, circles and GeoJSON regions coloured on a value scale), `CoreMapHeat`, `CoreMapRoutes` (direction arrows, flowing dashes, progress with the vehicle) and `CoreMapPoints` (pins with icons, written labels, clusters); `points` and `routes` stay as its simple form
  - Its own tools: zoom, show everything, full screen, a layer switch with base maps (`CORE_MAP_TILES`) and an area picked with a rectangle (`select-area`)
  - A layer with a `name` picks its items as `{ layer, id }`, and `select-area` gives the layer of each item inside (`items`), so layers whose ids repeat stay apart
  - The legend holds the colour scales of the layers; `useMapLayer` and `useCoreMap` let an application write a layer of its own
  *Contributors:* [@HelenaCA](#)  

- **Calendar, date picker and Gantt**  
  - `CoreDatePicker`: a field that opens a month calendar to pick a day or a period, with presets, days left out and marks; `CoreCalendarMonth` is that calendar on its own
  - `CoreCalendar`: events by month or by week; whole days as bars across their days, the rest at their time, "+n more" that opens the week
  - `CoreGantt`: rows on a timeline with their bars (progress, inner parts, warnings), points, markers, shaded ranges and the line of now; the scale follows the window or a switch, which offers only the scales that fit the window (at most 5000 columns), rows fold by group and only the rows in view are drawn
  *Contributors:* [@HelenaCA](#)  

- **Joins between the tables of an execution**  
  - The instance and solution schemas of a DAG take `join_key`, `columns_to_join` and `join_from` like the frontend-automation tables: the foreign key is hidden and its joined columns show the referenced row, read from the tables of the same execution (those of its own part first, instance or solution, then the other one). Editing the data of an execution, picking a value in the selector of a reference also sets its foreign key and its other joined columns
  *Contributors:* [@HelenaCA](#)  

### Changed
- **The charts follow the dark mode**  
  - `useChartTheme` reads the palette again when the app switches between light and dark, and lightens the series colours on the dark surfaces
  *Contributors:* [@HelenaCA](#)  

### Fixed
- **`apexcharts` and `vue3-apexcharts` are dependencies of core**  
  - The dashboard charts import them; they were installed only as dependencies of `mango-vue`
  *Contributors:* [@HelenaCA](#)  

- **Master table comparison of the tables the ETL loads from the database**  
  - The tables listed in `__metadata__.tables_from_db` of the ETL response are compared against the rows the ETL returned, not against the full master table, whatever `etl.enableEtlMetadataAndReview` says. Rows the ETL leaves out on purpose (e.g. filtered by date) no longer show up as differences; the flag only adds the review switches and the `POST /etl/update/` call
  - The baseline keeps a copy of each row, so the review table can still give an `id` to rows without one, and later edits show up as differences
  - A saved draft keeps those tables as the ETL returned them, so a resumed draft still compares against them. After `POST /etl/update/`, a response with `tables_from_db` takes a new baseline from its own rows; one without it keeps the baseline of the load
  *Contributors:* [@HelenaCA](#), [@david-hidalgo-baobab](#)  

## [4.3.10] - 21-12-2026

### Added
- **DAGs a role only reads**  
  - `read_only_schemas` in `rolesConfig` lists the DAGs where a role only reads (`'*'` for every DAG). On them the role does not create executions (the menu entry is hidden and `/project-execution` resolves to not-found), does not delete them or set them as the current plan, and does not edit an execution's data or its input data. A user with several roles edits a DAG if any of them can. `useCanEditExecutions()` gives apps the same rule for their own actions
  *Contributors:* [@HelenaCA](#)  

### Fixed
- **Permissions on a reload follow the active DAG**  
  - The first navigation after a reload checks the views against the DAG the session keeps, not the default one
  *Contributors:* [@HelenaCA](#)  

## [4.3.9] - 18-12-2026

### Fixed
- **Popovers, menus and hover cards open over the dialog they are in**  
  - A `CoreMultiSelect`, `CoreMenu`, `CorePopover` or `CoreHoverCard` inside a `CoreDialog` opened behind the dialog's overlay; it now opens on `--z-dialog-popover`, over the dialog and below the toasts. Outside a dialog they stay on `--z-popover`
  *Contributors:* [@HelenaCA](#)  

## [4.3.8] - 16-12-2026

### Fixed
- **Warnings given per language show in the app language**  
  - A warning whose `message` is `{ en, es, fr... }` shows only the text in the app's language (English, or the first language available, when that one is missing) and follows the language selector; it no longer appears as raw JSON with every language
  *Contributors:* [@HelenaCA](#)  

## [4.3.7] - 15-12-2026

### Added
- **Frontend-automation tables kept out of the menu**  
  - A table declared with `"visible": false` stays in the master-data configuration, but the drawer does not list it and the page of its group does not show it as a tab; a section whose tables are all hidden is not listed either
  *Contributors:* [@HelenaCA](#)  

## [4.3.6] - 15-12-2026

### Added
- **Premium modules add actions to the main actions of the execution history**  
  - New zones of the view `execution-history`: `detail-main-actions`, after "Load execution" and "Download Excel" in the detail, as buttons with text; and `row-actions`, after the actions at hand on a row of the list, as icon buttons
  *Contributors:* [@HelenaCA](#)  

### Changed
- **"Mark as current plan" sits with the main actions of the execution history**  
  - In the detail, it is a button with text next to "Load execution" and "Download Excel"; on a row of the list, an icon next to loading it and downloading its Excel
  *Contributors:* [@HelenaCA](#)  

## [4.3.5] - 15-12-2026

### Added
- **Premium modules add views inside frontend-automation sections**  
  - A premium module declares `sectionSubsections(ctx)`: pages served at `/configuration/section/{sectionId}/{path}` inside a section of the frontend automation, with their own title, icon, component, `roles`, `schemas` and `isVisible`
  - The app's own `frontendAutomationSectionSubsections` and the modules' are listed together, filtered by the user's roles and the active DAG. With `beforeTables`, a view is listed before the section's tables; otherwise after them
  - `defaultView` (also per DAG in `core.schemaOverrides`) can be one of those views: the app opens on it once the user's roles and the frontend config are loaded, and the role permissions are checked against the first segment of the path
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #335

## [4.3.4] - 14-12-2026

### Added
- **Title actions can reload the table on screen**  
  - The components of the zone `title-actions` of the view `section-view` also get `reload`: it drops the cached rows of the table on screen and loads them again, in a single table and in the selected tab of a group. An action that changes the table's data in the backend (a synchronization, an import) calls it to show the new rows
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #333
- **Restore a master table to its base data**  
  - When a table declares `reset` (`{ "url": "...", "http_method": "POST" }`, no body), its more-actions menu offers **Restore base data**. After a confirmation, the backend discards the user's own changes on that table, the changes staged and not saved yet are dropped too, and the table reloads with the current search and filters. The confirmation warns when there are changes not saved yet
  - The schema is built for each user, so the backend declares `reset` only to those who may call it. It is not offered on read-only tables nor on the tables of an execution
  - On an error, the message says the table could not be restored; for a 4xx it adds the backend's text
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #331

## [4.3.3] - 11-12-2026

### Added
- **PATCH requests**  
  - `apiClient.patch(url, data, headers, isExternal)` sends a partial update, with the same URL and session rules as `put`
  - The `patch_item` operation of a table sends PATCH, the method its backend declares
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #329

### Fixed
- **A launched execution shows when it starts running**  
  - The execution poller puts the new state on a loaded execution that goes from queued to running, without reading its data again, so the launch panel and the history show **Running** while it runs instead of **Queued** until it finishes
  - `LoadedExecution.withState(state)` gives the same execution in another state, with its data and the tables, filters and dashboard picked
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #330

## [4.3.2] - 11-12-2026

### Added
- **Premium modules add actions to a table's title**  
  - Zone `title-actions` of the view `section-view`: a premium module adds actions to the title of a table (master tables, and the instance and solution tables of an execution), next to the execution summary
  - Each component gets the table on screen (`tableKey`, the selected tab in a group) and the `sectionType`, and decides on which tables it shows. Without modules the title does not change
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #326

## [4.3.1] - 10-12-2026

### Added
- **The soft segmented control slides its pill**  
  - In the `soft` variant of `CoreSegmentedControl`, one pill under the buttons slides to the option picked, and is placed again when the value, the options, the size or the room of the control change. It shows in place the first time and does not slide with `prefers-reduced-motion: reduce`. `solid` does not change
  - Until the picked button can be measured, the picked button paints its own pill, as before
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #305
- **The personal token card shows the active token and can revoke it**  
  - The card in the user settings shows whether the token is active, expired or missing, its scope, its creation and expiry dates, and until when the token it replaced keeps working. **Revoke** asks for confirmation and calls `DELETE /user/api-key/`; the generate button reads **Replace token** while a token is active. With the feature off on the server (501), the card says so on load
  - `AuthService.getApiKeyStatus()` (`GET /user/api-key/`) and `revokeApiKey()`, optional on `AuthProvider`. Against a server without the status endpoint, the card works as in 4.3.0
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #320
- **Thin, rounded scrollbars**  
  - Every scrollbar of an app on the core is 8px wide, rounded, without arrow buttons, with a transparent track and a grey thumb that darkens under the pointer, from the colour tokens (it follows dark mode). `src/assets/styles/scrollbars.css`, loaded by `main.css`; the width is `--scrollbar-size` on `:root`
  - `CoreTabs` and `DataTableTabs` keep their scrollbar hidden; README "Design tokens"
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #321

### Fixed
- **Foreign keys that hold a business key of the referenced table**  
  - `join_key: "<table>.<column>"` on a foreign key of the frontend-automation schema names the column of the referenced table the key holds; without it, `id`. Tables, list enrichment, "Save all", the Excel upload and overwriting a master table look the referenced row up by that column and send it
  - "Save all" sends the stored foreign key of the joined columns the user did not edit, instead of resolving every one again from its display value. New rows still resolve all of them
  - Foreign keys to a table with a multi-column key keep using `id`; README, foreign key section
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #315
- **Table search and column filters on `get_list`**  
  - The search text goes in the search parameter `get_list` declares (`filters_on: null`), for the list, "load more" and the Excel download
  - `buildServerFilterQuery` turns the filters into `get_list` parameters and tells which ones it carried; the rest are applied to the loaded rows. `is_empty` sends `value_is_none`, `has_any_value` sends `value_is_not_none`, "is not" on a boolean parameter is sent with the opposite value, and an operator with no parameter of its own no longer sends every parameter of the column
  - The date range next to the search is offered for each symmetric `datetime_gte` / `datetime_lte` pair of date parameters; README "Search and column filters"
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #318
- **Translated errors of the backend**  
  - `getApiErrorMessageFromContent` resolves `error` and `message` to the current language when they come as `{ en, es, fr… }`, alone or at the head of `jsonschema_errors`, so the backend's reason shows instead of the generic message
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #322

## [4.3.0] - 04-12-2026

### Added
- **Loading an execution opens its default view**  
  - Picking an execution in the side menu's selector, or "Load execution" in the history, loads it and opens the page set by the new `executionDefaultView` (a route of the menu, e.g. `'plan-summary'`, or `'results'` / `'input-data'` for the first page of that group). Without it, the first page of the results opens; when the menu does not offer the results, the first page of the input data
  - Only pages the side menu offers open, so a page the user's role or the active DAG leaves out is never opened. An execution without a solution never opens on a page of its results, and an execution that fails to load opens no page
  - A user already on a page of the loaded execution (its input data, its results, its dashboards, an app section with `requiresSelectedExecution`) stays on it, now with the other execution, so the same table can be compared between executions
  - "See the result", once an execution is launched, follows the same rules; it used to open the first results page whatever the user's role or the execution's solution
  - `useExecutionLanding` (`composables/navigation`) holds the rules; README "Default view of an execution"
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #307
- **Frontend config blocks of premium modules**  
  - `GET /external/frontend-config/` may carry, per DAG, blocks of operations (`get_item`, `post_item`, `get_list`…) next to `etl` and `executions`, each with its `url`, `method`, `schema_arg`, `parameters` and `response_detail_fields`. `FrontendConfig` accepts them
  - `utils/frontendConfigOperations`: `frontendConfigBlockOfDag` gives the block of one DAG; `isFrontendConfigOperation` counts a missing or `null` operation as not allowed for the user's role; `resolveFrontendConfigRequest` gives the method, the path (without `/external`, which the API client adds), the DAG in `schema_arg` and the query, as GET params or in the path for other methods (e.g. `?force=true`); `detailFieldsOf` gives the fields of `response_detail_fields` with their translated titles, and `dateRangeFilterOf` the `datetime_gte` / `datetime_lte` pair of filters
  - No module logic lives in core; README "Frontend config blocks of premium modules"
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #309
- **Zones of the execution history for premium modules**  
  - The `viewSlots` of a `PremiumModule` are rendered: `getPremiumViewSlots(view, zone)` and `PremiumViewZone`. The `execution-history` view has three zones, each component getting the execution as a prop: `row-tags` (a row of the list), `detail-tags` (the tags of the selected execution) and `detail-actions` (the quick actions next to its name)
  - Without modules nothing renders and the history looks the same; README "Zones of the execution history"
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #309
- **Editing the data of an execution and handing it over to replanning**  
  - A `replanning` block per DAG in the frontend config (`exists`, `actions` among `none`, `recalculate_kpis` and `rerun`, `default_action`, `solution_target` `solution` or `instance`, and `republish`), read by `replanningSettingsOf` (`utils/replanning`). Unknown actions are dropped, a `default_action` outside `actions` falls back to the first one, and a block without `exists: true` or without a valid action leaves the flow off
  - `useExecutionEditing` (`composables/section-view`) decides what saving the edits of an execution does: replanning when the DAG has the block and a module provides `replanExecutionEdits`; otherwise the recalculation, with `enableSolutionRecalculation`; otherwise the execution's tables are read-only
  - The recalculation controller contract takes an optional `replanExecutionEdits(payload)` with the `ExecutionEditsPayload` type: on save, the edited instance and solution are handed over, and the pending edits are cleared when it returns `true` and kept when it returns `false`
  - `ExecutionRepository.updateExecution(id, { data, instance_id })` and `relaunchExecution(id, config, schema)` (`POST /execution/{id}/relaunch/`)
  - `CoreRadioGroup`: radio options with a line that explains each one, in the catalog (Forms)
  - An app whose DAGs have no `replanning` block works as in 4.2.2; README "Editing the data of an execution"
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #310

### Removed
- **The "Create new execution" button of the history**  
  - The title of the execution history no longer has the button: a new execution starts from "New execution" in the side menu, always at hand. Unlike the menu's, the button showed to roles that cannot create executions and led them to "Access denied"; they now see no way to create one. The history tour drops its last step, which pointed at it, and the `versionHistory.createNewExecution` text goes from the four languages
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #311

## [4.2.2] - 01-12-2026

### Added
- **End-to-end suite that each app runs against its own deployment**  
  - The suite (`tests/e2e/suite/`) ships with core, and an app runs it through `createCornflowE2EConfig` against its own frontend, backend and DAGs, with nothing mocked. It reads what the app has on from `window.cornflowUi.describe()` and tests it, checks that what is off does not show, and skips what does not apply with the reason
  - Each app gives its test data in a UAT file (`tests/e2e/uat.json`): per DAG, the execution config and a valid instance, one with errors and one with warnings, and optionally a solution of the valid one, an infeasible case and a failing-solver case. With the solution, the executions the tests need already solved are made through the API in a moment
  - Two modes: `shared`, for an environment others use, signs in with one user and touches only what it creates; `disposable` also creates a user per role. What a run creates is named after it (`[e2e] <run id> …`) and deleted at the end, also after failed tests, so two runs at the same time do not touch each other's data
  - Works with the security hardening of Cornflow 1.4: users with two-factor authentication (the suite makes their codes; `E2E_TOTP_SECRET` gives the secret of `E2E_USER`, and the users it creates turn it on themselves where the server requires it), access tokens that expire, the limit of sign-ins per minute and the password policy. In `disposable` mode, from Cornflow 1.4 on, `E2E_USER` is a platform administrator
  - Tests: sign in (a locked account, two-factor codes, backup codes and turning it on at the first sign-in, the notice of the previous sign-in, the legal notice); recovering the password (asking for the link, and its page); the session (renewed when it ends, closed on the server when signing out); execution history (filters, dates, deleting, downloading, relaunching, the detail of an execution and the days); create execution (load filters, the solver, each dataset through to its result, data from Excel and CSV files, a solution file, drafts, files that do not follow the schema, the detail of the checks); editing data and its review; loaded executions and their tabs; the data of an execution on screen and in Excel; the user's settings, signing out and the password (and the change the server asks for), two-factor authentication on and reset from the settings, and the personal API key; roles and permissions, and roles management (unlocking an account, resetting a user's two-factor authentication, giving a platform role); navigation, help and guided tours; several DAGs; dashboards; and master tables, read only; the tools of the data tables (search, order, filters, full screen, the list of tables); and app settings (the staging notice, warnings)
  - Every screen a test opens is checked for text keys shown untranslated and for errors of the app (uncaught errors, errors inside components and 5xx responses but 501, with which Cornflow says a function is off). At the end, a coverage report lists what was tested, what failed and what was not tested, with the reason, and the known core faults the run came across
  - Test ids (`data-testid`) and state attributes (`data-status`, `data-state`, `data-load-status`, `data-rows`, `data-value`…) on the screens the suite goes through: the side menu, the history, the create-execution page, data tables, dialogs, tours and help, roles management, dashboards and "not found". They change nothing the app does
  - `tests/e2e/README.md`: running the suite in an app, the UAT file, the modes, what it tests, the report and writing specs
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #292
- **`window.cornflowUi.describe()`**  
  - What a running app is made of, as data: its config (`core`), schemas, sign-in type, developer mode, staging environment, languages, registered modules, sections, roles (`rolesConfig`), help files, dashboards, the backend it talks to (`backendUrl`), what the backend says about each DAG (`frontendConfig`), the master tables of frontend automation (`masterData`) and the first-level keys of its texts (`i18nNamespaces`). It only reads. The end-to-end suite reads it to know what to test
  - `parametersBySchema`: per DAG, its `parameters` as the app sets them when that DAG is picked (the app's, with its `schemaOverrides` entry on top), so a test reads the settings of the DAG it works on
  - Each master table gives the data table it stands for (`modelTableName`, its `model_table_name`), which the create-execution review compares the loaded tables with
  - Published only on the pages of the end-to-end suite, which marks them (`window.__cornflowE2E`) before the app starts; anywhere else, as in production, there is no `window.cornflowUi`
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #292
- **The end-to-end suite tests the premium modules of cornflow-ui-enterprise**  
  - In an app built with cornflow-ui-enterprise, the suite also tests the modules it has on (`suite/specs/premium/`), and skips with the reason those it does not: the plan in force (its banner, its tab and its mark in the history, setting another one), replanning (the banner when the plan in force is out of date, a change of master data replanned, the data of an execution edited and launched again), the client's ETL (files and load filters, data from the database, its review and `/etl/update/`) and the AI assistant (who may use it, a question answered, a failure of its backend, the page suggestions)
  - The data of a new execution compared with the master tables (`enableMasterTableMatching`), a core feature: as the master has it, a row left out and one added, and using the master's data
  - The UAT file takes a `premium` section per DAG: the files and load filters of the ETL, and a question for the AI assistant
  - The core tests run in an app with the premium modules: the AI assistant's page suggestions are closed when they show (`closePageSuggestions`), the pointer leaves the side menu out of the page, the tabs the app opens with are not counted, a loaded execution is found by its id, the data card loads with whichever button it has, and the Excel and CSV files are not loaded where the client's ETL reads them
  - What the app makes by itself (replanning executions, conversations with the assistant) is deleted with the run. In `disposable` mode, the plan in force is set back after the test that changes it, and replanning works on a row of a master table that the test adds and deletes. A failure of the backend a test makes up (`simulatedFailure`) is not taken for an error of the app
  - Test ids and state attributes for these flows: the current plan and replanning tags of the history, its rows' execution id (`data-execution-id`), in the source bar of a table its origin, the file or database choice and the state of the comparison with the master table, the counts of that comparison and of its dialog (`data-count`), and the warning of a load (`data-card-warning`). They change nothing the app does
  - `tests/e2e/README.md`: the premium modules, the `premium` section of the UAT file, what changes data that is not the test's, and `E2E_USER` in `shared` mode against Cornflow 1.4.0rc1
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #296
- **Dashboard building blocks**  
  - `CoreCard`, `CoreStat` and `CoreRangeSlider` in `components/core/`; `CoreStatusBanner`, `CoreRangeFilter`, `CoreFigureGrid` and `CoreChart` in `components/core/dashboard/`; `useChartTheme` in `composables/`. Styled with the design tokens, without Vuetify, each with its block in the catalog (Dashboards section)
  - `CoreChart` keeps the functions in its options (axis and tooltip formatters, events) when they change, drawing the chart again; series updates go through `vue3-apexcharts`, which the app installs
  - New texts `common.from`, `common.to` and `dashboard.range.shown`. No existing component changes
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #291

### Removed
- **The previous end-to-end suite**  
  - Its specs, `auth.setup.ts`, `fixtures.ts`, `helpers/`, the corporate reporter and the e-mailed report (`test:e2e:send-report`, `test:e2e:full` and the `nodemailer` dependency)
  - **Breaking for suites built on it:** a layer that imports `fixtures`, `helpers/urlHelpers`, `helpers/executionHelpers` or `helpers/constants` from the core copy has to move to the new harness: `test` and `expect` from `.cornflow-core/harness/fixtures`, navigation with `openFromMenu`, and data through the `api` fixture (README "Writing specs"). The config factory keeps its options and its project names, so a layer's Playwright config still works
  - **Breaking for apps that ran it:** the credentials are now `E2E_USER` and `E2E_PASSWORD` (they were `PLAYWRIGHT_TEST_USER` and `PLAYWRIGHT_TEST_PASSWORD`; the suite says so when it finds the old names). `PLAYWRIGHT_BACKEND_URL` becomes the optional `E2E_BACKEND_URL`, and `PLAYWRIGHT_AUTH_TYPE`, `PLAYWRIGHT_TEST_TEMP_PASSWORD` and the `REPORT_*` variables are no longer read. Each app needs its UAT file (`tests/e2e/uat.json`, README "The UAT file"): without it the run stops before anything. Update `tests/e2e/.env.test.example` from core's
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #292

### Fixed
- **Security alerts and quality gate**  
  - Dependencies with security advisories updated, so `npm audit` finds none: `vue` 3.5.46, `vue-i18n` 11.4.24 (with `@intlify/*`), `vite` 8.1.7, `vitest` and `@vitest/coverage-v8` 4.1.12, `markdown-it` 14.3.3 and `dompurify` 3.4.18. Overrides: `glob` 14.0.7, `minimatch` 11.0.10 under `editorconfig`, `fast-uri` 3.1.9 and `fast-xml-parser` 5.12.1 raised; `undici` 7.30.2 and `brace-expansion` 2.1.8 under `readdir-glob` added
  - The pull request checks workflow runs with a read-only token (`permissions: contents: read`)
  - Regular expressions that could take quadratic time on long input replaced by linear scans: the tags of a solution's errors, the file name of a project locale and the trailing slashes of a return path; the return path is parsed against an `https` base
  - Functions above the cognitive complexity limit split into steps (the router guard, the grouping of load errors, the execution timeline, the filter chip value, the CSV-zip export, the tables of an execution's data and the configuration of a section), promise aggregators given promises only, the namespaces of the texts sorted with `localeCompare`, and the `void` operator left out of calls whose promise is not awaited. Nothing changes in what the app does
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #302

## [4.2.1] - 30-11-2026

### Added
- **Executions read in parts**  
  - An answer of `get_data` or `get_instance_data` can carry `data_filter`: the tables it narrows to one value, that value, the values that can be picked and the query parameter that picks one
  - Over those tables, the input data and the results show a bar with the value and a searchable selector; picking another value reads the execution again for it and keeps the tables, filters and dashboard picked on it
  - A running execution that finishes is read again for the value it shows, and the Excel download has the part on screen. An answer without `data_filter` shows as before
  - `FilterChip` takes `searchable`, with `searchPlaceholder` and `emptyText`
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #294

## [4.2.0] - 27-11-2026

### Added
- **After a forced sign-in, the user goes back to the page the session ended on**  
  - When the session ends (an expired or revoked session), the page being shown is kept, and the next sign-in, with Cornflow or a single sign-on provider, goes back to it once instead of the home page. Only pages of the app are followed: absolute URLs and the sign-in and sign-out pages are ignored. Logging out forgets it (`utils/returnTo`)
  - A request that finds the session already renewed by another one is sent again with the new token, without renewing it a second time
  *Contributors:* [@antoniogonzalezsuarez](#), [@HelenaCA](#)  
  *Commit ID:* #289
- **Premium modules can dock a panel on the right edge (`setRightPanelOffset` in the layout channel)**  
  - A premium component reports the width its panel takes on the right edge (a folded rail, a pinned side panel), as banners report their height at the top. The content, the top bar, the execution tabs and the help and warnings buttons end where the panel starts (`--app-right-offset`), also with the side menu pinned. Without premium panels nothing changes
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #290
- **Platform roles, locked accounts and two-factor resets in roles management**  
  - A platform administrator (`platform_admin`) counts as an administrator and gets `store.isPlatformAdmin`; the platform roles have their own icon, tone, description and permissions
  - When the server keeps the list of roles to platform administrators (403 on `GET /roles/`), anyone else is told so and keeps the users, without the roles panel or the edit button; a server without platform roles keeps the whole page for every administrator
  - Granting a platform role asks an administrator with two-factor authentication for a code (`totp_code` on `POST /user/role/`); a missing or wrong code says so, and the users are read again so the table shows what changed
  - Locked accounts show so and can be unlocked from their row (`PUT /user/<id>/unlock/`); the server decides who may, and an account it leaves to a platform administrator says so. Any administrator resets a user's two-factor authentication (`DELETE /user/<id>/mfa/`). Both after a confirmation
  *Contributors:* [@HelenaCA](#), [@ggsdc](#)  
  *Commit ID:* #286
- **Two-factor authentication and personal access token in the user settings**  
  - Two-factor authentication: whether it is on; turning it on (QR code, first code, backup codes) and resetting it after a confirmation, which closes every session and goes to the sign-in. A server that does not offer it (501, or 404 without two-factor authentication) is told apart, and the card says so in place of the button. The enrollment is shared with the sign-in (`useMfaEnrollment`)
  - Personal access token: generates one, read-only if asked, confirmed with a two-factor code when the user has it, shown once; a server with tokens off says so. Hidden with `enablePersonalTokens: false`
  - Turning on two-factor authentication renews the session tokens without dropping the role flags of the signed-in user
  *Contributors:* [@HelenaCA](#), [@ggsdc](#)  
  *Commit ID:* #285
- **Sign-in and session against a Cornflow server with the security hardening**  
  - Session: the short-lived access token is renewed with the refresh token (`POST /token/refresh/`) when a request finds it expired, and the request is sent again once. Requests that find it expired at once share one renewal; downloads and streams are renewed too. Logging out closes the session on the server (`POST /logout/`)
  - Two-factor authentication on the sign-in: the code of the authenticator app or a backup code; and, when the server requires it, the enrollment (QR code, its secret, first code and one-time backup codes) before the session
  - A password that has expired or must be renewed (`password_rotation`, or `change_password` on the login) keeps the user on their settings, with a notice, until it is changed
  - Password recovery: "Forgot your password?" asks for the reset link, and `/reset-password` sets the new password with the link's token, taken out of the address at once
  - The password forms ask for the current password and tick the server's policy: 12 characters, character classes, no spaces, no runs of 6 digits and a zxcvbn strength of 3 or more (its dictionaries load on demand). Changing the password closes every session, so the user signs in again
  - Too many attempts (429) and a locked account say so instead of "wrong credentials"; after the sign-in, a notice says when the previous one was; a legal notice sits under the form
  - New dependencies: `@zxcvbn-ts/core`, `@zxcvbn-ts/language-common` and `qrcode`
  *Contributors:* [@HelenaCA](#), [@ggsdc](#)  
  *Commit ID:* #284

### Fixed
- **A platform administrator sees the Administration group of the side menu**  
  - Since #286 a platform administrator (`platform_admin`) counts as an administrator, but the side menu still built the Administration group only for the `admin` role, so a platform administrator without it saw neither roles management nor the pages premium modules add there (`parent: 'admin'`). `useDrawerSections` now applies the same rule as the store
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #293
- **`usePageContext` lists a page only while it is on screen**  
  - Core's views live under `<keep-alive>`, so a page that was left stays mounted and its page-context entries stayed registered: an assistant offered the widgets of a page the user was no longer looking at. `usePageContext` now also unregisters the entry when its component is deactivated and registers it again when it is activated
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #283

## [4.1.0] - 24-11-2026

⚠️ The load filters of a DAG's ETL come from the backend (`GET /external/frontend-config/`): `pre_etl: true` in the config schema is not read. An application that marks its load filters that way publishes them in the `query` of its backend's frontend config before upgrading (see **Changed**).

### Added
- **Premium modules can add pages to Administration**  
  - A `PremiumDrawerSection` with `parent: 'admin'` is listed as a page of the core's Administration group (next to Roles management) instead of a group of its own. The group shows for admins when it has a page, so it no longer depends on roles management being on
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #275
- **The backend can serve the executions of a DAG (`executions` in `GET /external/frontend-config/`)**  
  - Per DAG, the backend declares one endpoint per operation on the executions: `get_list` (the history and the latest executions), `get_detail` (state polling, who launched it, its DAG), `put_detail` (an uploaded solution), `delete_detail` (a deletion), `get_data` (loading and downloading) and `get_instance_data` (the instance of a loaded execution). Paths go under `/external`, with `{id}` for the id
  - Each operation goes to the backend's endpoint, then, for the list only, to `executionsListEndpoint`, then to Cornflow. A DAG the answer leaves out, a key it leaves out or an unusable route (warned once in the console) goes to the next source, so a backend can serve the reads of a DAG and leave its updates and deletions to Cornflow, and an app whose backend declares nothing works as before
  - The frontend config is asked when the app has an external backend (`hasExternalApp`), with or without an ETL module
  - README "Execution endpoints": the format, the order, what each key is used for and the fields the core reads from each answer
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #278, #287
- **A DAG can have a create-execution flow of its own**  
  - `createExecution.component` can be set in a DAG's entry of `core.schemaOverrides`, and on that DAG it takes precedence over the app's flow. A DAG without one shows the app's flow, and without that, core's page
  - The `project-execution` route shows the flow of the active DAG and mounts the new DAG's flow on a switch. Within a DAG, the route's keep-alive keeps the flow and its draft
  - `docs/create-execution-flows.md`: the order in which the flows apply, a DAG's flow in `schemaOverrides`, and a flow that creates its executions through the app's backend instead of the draft
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #281

### Changed
- **Every list and download of a frontend-automation table carries the active DAG**  
  - In a deployment with several DAGs, `TableRepository.getList` and `downloadExcel` send `schema` with the active DAG next to the parameters the request already has (page, column filters, search), so a table several DAGs share can return only the rows that apply to the active one. With a single DAG the requests carry no `schema`, and a backend that ignores it returns every row
  - It reaches every list the core asks: the tables of the frontend-automation sections and their pages, the referenced tables of joined columns, the selectors fed by a table and the master tables matched against an execution's data
  - The referenced tables of joined columns are cached per DAG: after a switch they are asked again with the new DAG, and rows that arrive late for the DAG left behind are not kept. The open tables are asked again because a switch builds the views again
  - `docs/backend-several-dags.md`: what the backend of a deployment with several DAGs receives and how to answer it
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #269
- **Load filters from the backend (`GET /external/frontend-config/`)**  
  - The load filters a DAG's ETL asks for before bringing the data come from the backend: the `query` of the active DAG, a JSON schema read like the config schema, asked once after the login when the app has an external backend (`hasExternalApp`) and read by the ETL module. `pre_etl: true` in the config schema is not read
  - The label is the property's `title` (per language, or plain text) or its `description`
  - The filters keep their values apart from the execution config; one with `in_config` also fills that config key, so it reaches the data checks and the solve
  - A backend without the endpoint, or a DAG it leaves out, asks no load filters. The database is still offered with `etl.useEtlBackend` and `etl.enableLoadFromDb`
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #274

### Fixed
- **The data checks send the DAG of the instance or execution they check**  
  - A deployment closed to the DAGs of each user rejects a data check without `schema` (400, "The request does not specify a schema to use") and creates no check execution. `POST /data-check/instance/<id>/` sends the DAG of the instance just created next to the execution `config`, and `POST /data-check-kpis/execution/<id>/` sends the DAG of the execution, read from `GET /execution/<id>/`, both in the historical KPIs and when the execution files are regenerated. Neither takes the active DAG
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #274
- **The help button no longer covers the actions of a page header**  
  - The help button is fixed at the top-right corner and overlapped by about 16 px the actions at the right of a page title (for example "Create new execution" in the history). `CoreTitleView` now reserves space on its right so the actions end clear of it
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #273
- **Opening or refreshing a premium route no longer ends on the not-found page**  
  - `registerPlugins` added the premium routes after `app.use(router)`, which had already started the first navigation: a URL such as `/ai-chat` matched the catch-all and redirected to `/not-found`, while the same view opened from the menu worked. The premium routes and locales are now added before the router is installed
  *Contributors:* [@antoniogonzalezsuarez](#)  
  *Commit ID:* #272

## [4.0.0] - 05-11-2026

Version 4 redraws the core on its own components (Reka UI underneath, no Vuetify in what it draws) and removes the components, settings and extension points that the new screens leave unused. See **Removed** before upgrading an application that imports core files by path.

### Added
- **Settings per DAG with `core.schemaOverrides`**  
  - A DAG's settings are the app's `parameters` with its entry merged on top; `dashboardLayout` / `instanceDashboardLayout` replace the app's layouts on that DAG. Settings of the whole application (`valuesJsonPath`, `schemaLabels`, roles management…) are ignored with a console warning
  - `getAppParameters()` / `getAppCoreConfig()` (`utils/appParameters`) read the active DAG's settings reactively; the core and the extension context (`ctx.getConfig()`, `ctx.isFeatureEnabled()`) read them that way
  - After a DAG switch the user stays on the view on screen when the new DAG has it, and goes to its `defaultView` otherwise
  - Sub-sections of frontend-automation sections may declare `roles` and `schemas`
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #244
- **Design tokens**  
  - `src/assets/styles/tokens.css` (colour, type, spacing, radii, shadows, tones, layers and motion), taken from the app's `variables.css`; the Vuetify `primary` follows the app's `--primary`
  - `npm run catalog`: a development page with the tokens and the core components (`dev/` is not published)
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #245, #254
- **Execution history filters and pre-ETL options from frontend-automation tables**  
  - `executionFilters`: selectors of the history fed by a frontend-automation table (`joinFrom: '<table>.<column>'`); the picked row `id` goes to the executions list, which `executionsListEndpoint` can point at a backend that filters by it
  - `join_from` on a config schema property: the parameter is a select (or a select of several, for an array) with the rows of that table
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #239
- **Table lists asked per DAG**  
  - In a deployment with several DAGs, a selector fed by a frontend-automation table asks its list with `schema` set to the active DAG, so the backend can return only the rows that apply to it; with a single DAG the list is asked without parameters, and a backend that ignores `schema` returns every row
  - A DAG switch asks the options of the history filters, the pre-ETL parameters and the parameter names of the execution detail again
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #265
- **Dark mode, opt-in per application** (`enableDarkMode`, off by default)  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #254

### Changed
- **Redesigned screens on the core's own components**  
  - Execution history: a list and a detail side by side, a filter bar (search, table filters, date, filters added from a menu) and quick actions next to the name
  - Create execution: one page (data card and launch panel) built on `useExecutionDraft`; `createExecution.component` still lets an app use its own screen
  - Side menu with the loaded execution apart and the module selector, an execution tab bar in the same look, and a summary of the loaded execution at the head of its views
  - Sign-in page in two layouts
  - Own data table for master data, execution data and the review of a new execution
  - User settings, menus, help, warnings and roles management
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #254
- **`sonar.projectVersion`**  
  - 4.0.0, in step with `package.json`

### Removed
- **The create-execution wizard**  
  - `ProjectExecutionView` and its step components, `createExecution.flow` and the `CreateExecutionFlow` type, and the premium extension point for wizard steps (`PremiumWizardStep`, `wizardSteps`)
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #254
- **`etl.alternativeParameterFields`**  
  - The short form that built a `parameters` workbook for the ETL; values that select the data to load are `pre_etl` parameters
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #254
- **Components the new screens replace**  
  - `CoreTable`, `CoreFiltersPanel`, `CoreModal`, `CoreBulkEditModal`, `CoreBulkUploadModal`, `FloatingSelectionBar`, `PendingChangesReviewModal`, `PendingChangeFieldInput`, `DataComparisonModal`, `SectionSingleTable`, `SectionGroupTable`, `SimpleList`, `CorePanelData`, `MasterTableMatchCard`, `MetadataTableSwitch`, `MetadataParameterCheckbox`, `ProjectExecutionsTable`, `ModuleSwitcher`, `AppHeader`, `DateRangePicker`, `LogInSignUp`, `CoreDropdownMenuItem`, the composables only they used (`core-table/*`, `project-execution-table/*`, `useFullscreen`) and their styles
  - `ExecutionInfoCard` and `ExecutionInfoMenu`: the summary of the loaded execution (`ExecutionSummary`) heads the views of an execution, dashboards included, so an app view that drew them drops them
  - User sign-up (`AuthService.signup`, `enableSignup`) and the `baobabLogo` export of `utils/assets`
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #254

### Fixed
- **Navigation gating accepts entries of app configs without `roles` or `schemas`**  
  - `isEntryVisibleFor` takes any object, so an app whose `src/app/config.ts` predates those keys passes `vue-tsc`
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #246

## [3.6.0] - 20-10-2026

### Added
- **Several DAGs per session (opt-in)**  
  - `schema` / `VITE_APP_SCHEMA` accepts a comma-separated list (or an array in `values.json`); the first name is the default DAG and a single name keeps a single-DAG deployment
  - After the login, with more than one DAG configured, the store asks `GET /schema/` which DAGs the user has: one opens the app on it, several show the module selector, none shows a no-access message
  - `setActiveSchema(name)` switches DAG without reloading the page and runs the `onActiveSchemaChanged` extension hooks; `ctx.getActiveSchema()` is available to extensions
  - `appSections`, dashboard pages and their routes may declare `roles` and `schemas`; the drawer hides what does not apply and the router sends gated routes to `/not-found?reason=forbidden`
  - Fixed top stack in `IndexView` (top bar, staging notice, premium banners) with an `app-top-bar` slot for premium modules
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #238

### Fixed
- **Role-gated banners and drawer entries show right after the login**  
  - `ctx.getRoleNames()` reads the roles from the store, falling back to sessionStorage
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #238
- **A new login starts with a clean session**  
  - `LoginView` resets the session store, so logging out and in again in the same tab does not keep the previous user's executions and data
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #238
- **No second scrollbar with the staging notice**  
  - The staging notice and the premium banners live in the fixed top stack and no longer make the page taller than the window or overlap each other
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #238

## [3.5.2] - 16-10-2026

### Fixed
- **`values.json` found for apps served under a sub-path**  
  - The URL was built from the hostname alone, so an app served under a sub-path requested `values.json` at the root of the host, got a 404 and fell back to the build-time variables: no backend URL, and the cornflow login instead of the deployment's Azure or Cognito one
  - `valuesJsonPath` is now resolved against the page: a relative `values.json` finds the file next to the app, and the default `/values.json` keeps pointing at the root of the host
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #240

## [3.5.1] - 14-10-2026

### Fixed
- **Config fields the app declares with a `source` or a `default` are kept**  
  - `applySchemaConfigToAppConfig` replaced `configFields` with the fields derived from the schema whenever its config has `properties`, so a field that reads its value from an instance table, or sends a default, never reached `loadConfigFieldValues` and the execution config went out with the solver only
  - `mergeAppConfigFields` keeps those fields on top of the schema's: their properties win over those of the schema field with the same key, and they are kept when the schema has no such property. The rest of the app fields still give way to the schema
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #236

### Added
- **Console warning for a config field whose `source` has no value**  
  - `ProjectExecutionView` warns when a field with a `source` finds nothing in the loaded instance, because the table is missing or no row matches; the solver would otherwise run on its own defaults without a trace
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #236

## [3.5.0] - 08-10-2026

### Fixed
- **Tables declared `"visible": false` are hidden**  
  - The table-level flag was only applied by the tab view that #186 removed, so hidden tables kept their drawer entry and tab in the input data and results sections and in the instance review
  - The drawer configuration and the review tabs now leave them out; their data stays in the instance or solution, so custom dashboards that read it keep working
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #234

- **`showTablesWithoutSchema` decides whether undeclared tables are listed**  
  - The flag had no effect since #186: the drawer never listed a data table the schema does not declare, and the instance review always did
  - With `true`, the input data and results sections list undeclared array tables in the default group, with columns and types from their first row
  - With `false` (the default), the instance review gives them no tab; a table matched to a master table counts as declared
  - The Excel download is unchanged and includes them either way
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #234

### Removed
- **`getTableVisible` and `getTableDataNames`**  
  - Removed from `utils/tableUtils`; nothing called them
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #234

### Changed
- **`sonar.projectVersion`**  
  - Had been left at 3.2.9 and is now kept in step with `package.json`

## [3.4.1] - 02-10-2026

### Fixed
- **`config.languages` no longer required of every client**  
  - #225 called `appConfig.getLanguages()` on the consumer's own `Config` class, and the clients written before that setting existed do not declare it, so `vue-tsc` failed in all of them while the app itself ran fine
  - `readConfiguredLanguages()` reads the method when it is there and returns an empty list when it is not, which already meant "offer every core language"
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #231

## [3.4.0] - 02-10-2026

### Added
- **Configurable instance upload file formats**  
  - Added `instanceFileFormats` to the core parameters: a deployment that only ever receives Excel can narrow the upload drop zone instead of advertising `json` and `csv` it cannot use
  - Unreadable extensions are dropped with a console warning, and a list that ends up empty falls back to the default, so a typo narrows nothing rather than blocking every upload
  - `xls`, `xlsm` and `xlsb` can be opted into; the parser already read them
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #227

- **Schema-declared column order**  
  - Tables and exports honour an `order` list written by the backend beside `required`, accepted both on the table and inside `items`
  - It orders columns without selecting them: a partial `order` places what it names and leaves the rest behind it
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #228

- **Project languages driven by configuration**  
  - The visible languages now come from `config.languages` instead of being fixed
  *Contributors:* [@sergiodelatorre](#)  
  *Commit ID:* #225

### Fixed
- **One column-order rule for every table and every export**  
  - The interface and the Excel download disagreed about column order, and the frontend-automation tables followed a third path of their own
  - All of them now share one rule: with rows the data decides, without rows `required` does, and `order` outranks both
  - Empty tables keep every column instead of only the mandatory ones, and tables with no `required` are no longer dropped from the workbook
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #228

- **File processors on master-data uploads**  
  - The configured `fileProcessors` only ran on the instance-load path, so "edit all master tables" and the per-table bulk upload sent the raw file and the backend rejected it
  - Extracted to a shared `useFilePreProcessing` so all three upload routes go through it
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #226

- **`$vuetify` messages rendered as raw keys**  
  - The hand-written `$vuetify` block covered 5 of the ~26 message groups Vuetify asks for, and the vue-i18n adapter prints the raw key for anything missing, so `$vuetify.fileInput.counterSize` appeared verbatim in the bulk-upload modal
  - Vuetify's own locale is now the base, with the project translations on top
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #226

### Changed
- **Version in `package-lock.json`**  
  - The lockfile had been left at 3.2.6 and is now kept in step with `package.json`

## [3.3.0] - 30-09-2026

### Added
- **Pre-ETL parameters in the load-instance step**  
  - Config parameters marked `pre_etl: true` in the JSON schema are asked for alongside the instance upload and sent to the ETL, the data checks and the solve
  - Shown as a grid in the left column of the same step, two fields per row
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #221

### Fixed
- **UTC hours**  
  - Corrected the hour handling that shifted times in the execution views
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #220

## [3.2.9] - 28-09-2026

### Added
- **Hide the solver column from the execution history**  
  - `showSolver` in `showExtraProjectExecutionColumns`; unlike the rest it defaults to shown, so deployments with a single solver can drop a column that carries no information
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #218

### Fixed
- **`canEditAllMasterTables` checked the wrong flag**  
  *Contributors:* [@sergiodelatorre](#)  
  *Commit ID:* #219

## [3.2.8] - 22-09-2026

### Fixed
- **Solution Excel column order**  
  - `getArrayTypeExportHeaders` was letting the schema's `properties` order override the data's own, a regression from #186; the data order is the default again and the schema order became opt-in for the one call site that builds its schema from the configured columns
  - Fixed in both copies of the function, the main thread and the Excel Web Worker
  *Contributors:* [@david-hidalgo-baobab](#)  
  *Commit ID:* #215

## [3.2.7] - 16-09-2026

### Changed
- **Historical components migrated to `<script setup>`**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #213

## [3.2.6] - 15-09-2026

### Fixed
- **Dependabot alerts**  
  - Resolved the open dependency vulnerability alerts
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #211

## [3.2.5] - 26-08-2026

### Added
- **Unit specs recovered from an enterprise branch**  
  - 11 specs that had been stranded outside the core
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #204

### Changed
- **CI runners on Node 24**  
  - Moved the runners and recorded the real cause of the Sonar 413
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #206

### Fixed
- **Frontend automation: a null `schemas` means no schema restriction**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #205

- **Dependency vulnerabilities**  
  - `npm audit` clean
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #201

### Removed
- **Hardening branch reverted**  
  - #196 was reverted in #203
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #203

## [3.2.4] - 10-08-2026

### Added
- **End-to-end tests**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #198

## [3.2.3] - 06-08-2026

### Fixed
- **Router built after config init**  
  - `useHashMode` was read before the config had resolved, so it was ignored
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #199

## [3.2.2] - 05-08-2026

### Fixed
- **Consumer app locales loaded via the `@/` alias**  
  - A relative path broke the lookup once the core was consumed as a package
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #197

## [3.2.1] - 15-07-2026

### Changed
- **Spanish code comments translated to English**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #193

### Fixed
- **Create-execution view scrolls to the wizard buttons**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #194

## [3.2.0] - 09-07-2026

### Added
- **Frontend automation moved into the core**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #188

- **Execution polling hardening**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #187

### Fixed
- **Core table: deferred height timer cancelled and DOM access guarded**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #191

- **ReDoS in the email regex (S5852)**  
  - Bounded the quantifiers
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #190

- **CI inherited from the carve**  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #189

## [3.1.0] - 07-07-2026

### Added
- **Frontend-automation module shipped in the core**  
  *Contributors:* [@HelenaCA](#)

### Changed
- **Core re-baseline v3**  
  - The baseline the whole 3.x line builds on
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #186

## [3.0.3] - 01-07-2026

### Added
- **Edit a user profile from the roles dialog**  
  *Contributors:* [@HelenaCA](#)

### Changed
- **Dependency bumps**  
  - vue 3.5.39, vue-i18n 11.4.6, dompurify, prettier, @types/node, @aws-amplify/core
  *Contributors:* [@HelenaCA](#)

### Fixed
- **Large table exports routed through the worker/zip path**  
  - Avoids freezing the tab on datasets that would otherwise exhaust memory
  *Contributors:* [@HelenaCA](#)

## [3.0.2] - 30-06-2026

### Fixed
- **TypeScript 6.0 and vue-tsc errors**  
  - tsconfig deprecations and pre-existing type debt
  *Contributors:* [@HelenaCA](#)

## [3.0.1] - 29-06-2026

### Changed
- **The core is consumable as a package** (breaking)  
  - Self-referencing imports and an explicit exports map, so a client can depend on `@cornflow-ui/core` instead of cloning the codebase
  *Contributors:* [@HelenaCA](#)

## [3.0.0] - 29-06-2026

### Changed
- **Re-baselined as `@cornflow-ui/core`** (breaking)  
  - The repository becomes the shared core package the client frontends consume, rather than an application in its own right
  *Contributors:* [@HelenaCA](#)

### Added
- **Frontend-automation filters, sections and automatic dashboards**  
  - Filtering in frontend automation (#182), new frontend-automation and app-specific sections (#180), improved automatic dashboards (#179), instance setting (#177) and search input operation (#178)
  *Contributors:* [@HelenaCA](#)

> Versions 2.x were never released: the project went from the 1.x application to the 3.x core package.

## [1.3.2] - 24-09-2025

### Added
- **PR checks workflow and issue templates**  
  - Added pull request checks workflow for automated code quality validation
  - Implemented issue templates to standardize bug reports and feature requests
  - Enhanced development workflow with automated checks
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #163

### Changed
- **HTML name implementation**  
  - Implemented dynamic name configuration in HTML document
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #164

### Fixed
- **GitHub security improvements**  
  - Fixed GitHub security vulnerabilities and warnings
  - Enhanced repository security configuration
  - Improved dependency security and vulnerability management
  *Contributors:* [@HelenaCA](#)

## [1.3.1] - 02-09-2025

### Changed
- **Configuration management improvements**  
  - Refactored app/config.ts to only contain app codebase config values
  - Improved separation of concerns between environment and codebase configuration
  - Enhanced documentation for two-layer configuration system
  - Added clear guidelines for environment variable usage
  - Improved portability across different deployment environments
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #149

- **Code quality enhancements**  
  - Refactored codebase to meet SonarQube quality gate standards
  - Improved code maintainability and reduced technical debt
  - Enhanced code documentation and type definitions
  - Fixed code smells and potential vulnerabilities
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #147

## [1.3.0] - 20-08-2025

### Added
- **User manual and dashboard improvements**  
  - Added download user manual with correct href functionality
  - Added showDashboardMainView config parameter for better dashboard control
  - Updated README documentation with new features
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #127

- **New modern login page design**  
  - Implemented new sign in landing page with modern design
  - Added multiple ways of log-in functionality
  - Added dynamic background image with moving cards
  - Added prominent display of company logo and baobab logo
  - Added new platform name displayed on login interface
  - Positioned login form on the right side with application name title
  - Added options to log in with Google and Microsoft when configurations are enabled
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #128

- **Added default language and values json path**  
  - Added configurable values.json path in app configuration
  - Added configurable default language setting (defaulting to 'es')
  - Enhanced flexibility for localization efforts
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #134

- **Instance checks excel export**  
  - Added "Download instance checks" button on instance checks view
  - Implemented XLSX (Excel) export functionality for instance check data
  - Enhanced analysis and reporting capabilities
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #141

- **External app integration enhancements**  
  - Added fullname display option for better user identification
  - Added staging environment warning option for development safety
  - Improved refresh token handling for OpenID authentication
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #145

- **Comprehensive unit testing implementation**  
  - Implemented comprehensive core unit testing with Vitest
  - Achieved 90% test coverage
  - Added workflow to ensure unit tests pass in CI/CD pipeline
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #146

- **Package management improvements**  
  - Added package-lock.json for better dependency management
  - Updated all package.json library versions with exact versions (without ^)
  - Enhanced build reproducibility and stability

### Fixed
- **Data validation error handling fix**  
  - Fixed UI hanging indefinitely when check data fails
  - Improved error handling for DAG data validation failures
  - Added proper error messages instructing users to contact support
  - Enhanced user feedback during data validation processes
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #133

- **Date processing and navigation fixes**  
  - Fixed incorrect date header handling in data processing utilities
  - Preserved original date string formats in instance and solution data
  - Fixed incorrect redirection after execution load (now redirects to solution tables)
  - Improved date format consistency across the application
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #140

- **Authentication-specific UI improvements**  
  - Hidden "Change password" option when using external authentication methods
  - Improved user interface consistency for non-Cornflow authentication
  - Enhanced user experience by removing non-applicable options
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #142

- **Excel processing improvements**  
  - Fixed handling of empty Excel sheets in data processing
  - Improved error handling for edge cases in file processing
  - Enhanced stability of data import/export functionality

- **Project execution workflow fix**  
  - Fixed solver step reset when creating new project executions
  - Improved workflow consistency in execution creation process
  - Enhanced user experience during project setup

### Changed
- **Login interface visual improvements**  
  - Fixed border radius styling for new login cards
  - Improved visual consistency of login interface
  - Enhanced overall login page aesthetics
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #143

## [1.2.0] - 09-06-2025

### Added
- **Feature/manual user in public**  
  - Moved user manual PDF files from src/app/assets/manual/ to public/manual/ for better production deployment
  - Updated manual file path in HelpMenu.vue
  - Updated README.md documentation
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #125

- **Feature/developer mode**  
  - Implemented isDeveloperMode config variable to enable developer mode for creating executions with solution files without solving
  - Implemented isExternalApp .env or values.json variable for better backend endpoint definition
  - Added cornflow version in the help center menu
  - Updated README with new functionality documentation
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #122

- **Feature/multiple excel import**  
  - Added support for uploading multiple files when uploading an instance
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #120

- **Feature/new config value extra table fields**  
  - Added possibility to show new columns in Project execution table (username and end time)
  - Improved code maintainability through refactoring
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #117

### Changed
- **Schema visibility improvements**  
  - Added parameter in config.ts to toggle visibility of tables without json schema
  - Improved handling of .zip type responses
  - Added loading spinners for file downloads and execution loading
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #121

## [1.1.4] - 09-04-2025

### Added
- **Feature/improve checks flow**  
  Fixed an issue with the checks flow: When running checks, there are three possible outcomes: all checks pass, some checks fail, or the checks encounter a critical error. Previously, when a DAG was triggered for checks and failed, the frontend didn't capture this failure, leaving the issue unnoticed. Now, this information is properly retrieved, preventing further progress if the DAG encounters a failure.  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #114

- **Feature/cognito fixes**  
  - Better redirect handling for cognito auth (delete all session storage and local storage data when sign out or before login)
  - Improved history execution style table
  - Added hash mode in config to be able to decide if hash mode is active or not in routing
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #113

## [1.1.3] - 04-03-2025

### Added
- **Bugfix: export excel with hidden tables and columns**  
  Fixed an issue where hidden tables and columns were still being exported in the Excel file.  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #108

- **New mango vue release**  
  Implemented a new version of mango vue, introducing updated features and improved functionality.  
  *Contributors:* [@HelenaCA](#) 
  *Commit ID:* #107

- **Cognito Auth improvements**  
  - Enhanced OpenID authentication for proper refresh token functionality
  - Updated authentication to use Bearer token instead of access_token
  - Improved configuration handling with values.json and .env fallback
  - Enhanced sign out functionality for OpenID enabled systems
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #106

- **Schema visibility management**  
  - Added visible prop in schema for tables and columns visibility control
  - Improved instance table handling for non-schema tables
  - Refactored table/schema management logic into composables
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #105

### Fixed
- **UI Component Warnings**  
  - Resolved app drawer warnings
  - Fixed app tab warnings
  - Improved drawer text styling
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #104

- **Input Output Datatable Rendering**  
  Fixed conflicts in InputOutputDatatable component rendering with other views.  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #101

## [1.1.2] - 07-01-2025 

### Added
- **Authentication openID improvements**  
  Enhanced authentication openId system functionality.  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #93

### Changed
- **Configuration environment updates**
  - Added schema app as environment variable  
  - Updated config environment build arguments  
  - New values.json configuration form  
  *Contributors:* [@HelenaCA](#)
  *Commit ID:* #87, #90, #89

- **OpenID implementation**  
  - Implemented OpenID login functionality  
  - Added OpenID login redirect feature  
  *Contributors:* [@HelenaCA](#)  
  *Commit ID:* #81, #86

## [1.1.1] - 26-11-2024

### Added
- **Specific locale tests for app clients**  
  Added localized testing for app clients, enhancing compatibility across regions.  
  *Contributors:* [@HelenaCA](#)
  *Commit ID:* #75  

- **New mango vue release**  
  Implemented a new version of mango vue, introducing updated features and improved functionality.  
  *Contributors:* [@HelenaCA](#) 
  *Commit ID:* #74, #79

### Fixed
- **Filters display issue**  
  Resolved a bug causing selected filters to not be highlighted correctly.  
  *Contributors:* [@HelenaCA](#)
  *Commit ID:* #76  
