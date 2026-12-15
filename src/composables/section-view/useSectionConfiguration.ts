import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import {
  getSectionType,
  getConfigurationBySection,
  filterValidationTablesWithData,
  enrichConfigWithChecksData,
  enrichConfigWithTablesWithoutSchema,
} from '@cornflow-ui/core/services/FrontendAutomationService'
import { applyKpiDisplayMode } from '@cornflow-ui/core/utils/kpiTableUtils'

// Types
export interface TableConfig {
  title: string
  icon?: string
  group?: string | null
  /** `false` for a table the drawer and the group pages do not list. */
  visible?: boolean
  [key: string]: any
}

export function useSectionConfiguration() {
  const route = useRoute()
  const generalStore = useGeneralStore()
  const { locale } = useI18n()

  const sectionType = computed(() => {
    return getSectionType(route.path)
  })

  /** The data the section shows: the instance on the input data, the solution on the results. */
  function sectionData(executionData: any) {
    if (sectionType.value === 'input-data') {
      return executionData.experiment?.instance || executionData.instance
    }
    if (sectionType.value === 'results') {
      return executionData.experiment?.solution || executionData.solution
    }
    return undefined
  }

  /** The tables of the checks with data, and those without a schema where the app shows them. */
  function withDataTables(config: any, dataSource: any) {
    let enriched = enrichConfigWithChecksData(config, dataSource, locale.value)
    enriched = filterValidationTablesWithData(enriched, dataSource)
    if (generalStore.appConfig?.parameters?.showTablesWithoutSchema !== true) return enriched
    return enrichConfigWithTablesWithoutSchema(
      enriched,
      dataSource,
      sectionType.value === 'input-data' ? 'instance' : 'solution',
      locale.value,
    )
  }

  /** The KPI tables of the results, as `kpiTablesDisplayMode` shows them. */
  function withKpiTables(config: any, executionData: any) {
    const kpiMode = generalStore.appConfig?.parameters?.kpiTablesDisplayMode ?? 'disabled'
    if (kpiMode === 'disabled') return config
    const solution = executionData.experiment?.solution || executionData.solution
    return applyKpiDisplayMode(config, solution?.rawKpis ?? null, kpiMode, locale.value)
  }

  const currentConfiguration = computed(() => {
    const configurations = generalStore.getConfigurations
    if (!configurations) return {}

    let config = getConfigurationBySection(configurations, sectionType.value)
    const executionData = generalStore.selectedExecution
    const showsExecutionData =
      sectionType.value === 'input-data' || sectionType.value === 'results'
    if (!showsExecutionData || !executionData) return config

    const dataSource = sectionData(executionData)
    if (dataSource) config = withDataTables(config, dataSource)
    if (sectionType.value === 'results') config = withKpiTables(config, executionData)
    return config
  })

  return {
    sectionType,
    currentConfiguration,
  }
}
