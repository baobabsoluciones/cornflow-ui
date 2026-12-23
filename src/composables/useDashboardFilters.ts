/**
 * The values of a dashboard's filters (see `filterModel`): where they start, which are set, how
 * they filter rows held in the browser, and, with `syncWithUrl`, kept in the URL so a filtered
 * view can be reloaded or shared.
 *
 *   const { filters, activeCount, reset, filterRows } = useDashboardFilters(fields, {
 *     defaults: { horizon: { from: '2026-01-05', to: null } },
 *     syncWithUrl: true,
 *   })
 *   const rows = computed(() => filterRows(allRows.value))
 *
 *   <CoreFilterBar v-model="filters" :fields="fields" :defaults="defaults" />
 *
 * In the URL each filter that differs from its default is a query parameter, under its key (with
 * `syncWithUrl: 'f_'`, under `f_<key>`, for a page whose own parameters could clash). The other
 * query parameters of the page are kept.
 *
 * Until the user changes a filter, the filters follow the URL the page was opened with and the
 * defaults, read again whenever the fields or the defaults change: options that come from the API
 * after the page opens still take the values in the URL. The URL changes only when the user
 * changes a filter; from then on a field added later starts at its default.
 */
import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  decodeFilters,
  encodeFilters,
  initialFilters,
  matchesFilters,
  sameFilter,
  type CoreFilterField,
  type CoreFilterValues,
} from '@cornflow-ui/core/components/core/dashboard/filterModel'

export interface DashboardFiltersOptions {
  /** The values the filters start at and go back to on reset; the others start empty. */
  defaults?: MaybeRefOrGetter<CoreFilterValues>
  /** Keeps the filters in the URL query; a text is the prefix of their parameters. */
  syncWithUrl?: boolean | string
}

export function useDashboardFilters(
  fields: MaybeRefOrGetter<CoreFilterField[]>,
  options: DashboardFiltersOptions = {},
) {
  const base = computed(() => initialFilters(toValue(fields), toValue(options.defaults) ?? {}))
  const prefix = typeof options.syncWithUrl === 'string' ? options.syncWithUrl : ''
  const route = options.syncWithUrl ? useRoute() : null
  const router = options.syncWithUrl ? useRouter() : null

  /** The query the page was opened with. */
  const openedWith: Record<string, unknown> = route ? { ...route.query } : {}

  /** The query parameters of the filters in the URL the page was opened with, by filter key. */
  const ownQuery = (): Record<string, unknown> =>
    Object.fromEntries(
      toValue(fields)
        .filter((field) => `${prefix}${field.key}` in openedWith)
        .map((field) => [field.key, openedWith[`${prefix}${field.key}`]]),
    )

  const fromUrlAndDefaults = () => decodeFilters(toValue(fields), ownQuery(), base.value)

  const filters = ref<CoreFilterValues>(fromUrlAndDefaults())
  /** What the filters were last set to from the URL and the defaults, while the user changed none. */
  let seeded: string | null = JSON.stringify(filters.value)

  /** The filters set to something else than their default. */
  const activeKeys = computed(() =>
    toValue(fields)
      .filter((field) => !sameFilter(field, filters.value[field.key], base.value[field.key]))
      .map((field) => field.key),
  )

  const activeCount = computed(() => activeKeys.value.length)

  const isActive = (key: string) => activeKeys.value.includes(key)

  function reset() {
    filters.value = { ...base.value }
  }

  /** Whether a row passes every filter. */
  const matches = (row: unknown) => matchesFilters(row, filters.value, toValue(fields))

  /** The rows that pass every filter. */
  const filterRows = <T>(rows: T[]): T[] => rows.filter(matches)

  // Fields (their options) or defaults that change: the filters follow them until the user changes
  // one. After that, a filter added later starts at its default; one taken away leaves the values.
  watch(
    () => JSON.stringify([toValue(fields), toValue(options.defaults) ?? {}]),
    () => {
      if (seeded !== null) {
        filters.value = fromUrlAndDefaults()
        seeded = JSON.stringify(filters.value)
        return
      }
      const missing = toValue(fields).filter((field) => !(field.key in filters.value))
      if (!missing.length) return
      const next = { ...filters.value }
      for (const field of missing) next[field.key] = base.value[field.key]
      filters.value = next
    },
  )

  watch(
    filters,
    (values) => {
      if (seeded !== null) {
        if (JSON.stringify(values) === seeded) return
        seeded = null
      }
      if (!route || !router) return
      const own = encodeFilters(toValue(fields), values, base.value)
      const query: Record<string, unknown> = { ...route.query }
      for (const field of toValue(fields)) delete query[`${prefix}${field.key}`]
      for (const [key, value] of Object.entries(own)) query[`${prefix}${key}`] = value
      if (JSON.stringify(query) !== JSON.stringify(route.query)) {
        router.replace({ query: query as Record<string, string> })
      }
    },
    { deep: true },
  )

  return { filters, base, activeKeys, activeCount, isActive, reset, matches, filterRows }
}
