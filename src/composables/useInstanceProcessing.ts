/**
 * Composable for processing instance files with improved architecture
 * Handles ETL backend decisions, file processing, and instance merging
 */

import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import { getPremiumEtlBackend } from '@cornflow-ui/core/plugins/extensions'
import { useFilePreProcessing } from '@cornflow-ui/core/composables/useFilePreProcessing'
import { useFileProcessors } from '@/app/composables/useFileProcessors'
import { Instance } from '@/app/models/Instance'
import {
  formatValidationErrorsWithTitle,
  formatErrorDetails,
} from '@cornflow-ui/core/utils/errorFormatting'
import type { ErrorObject } from 'ajv'
import {
  FILE_EXTENSIONS,
  SUPPORTED_DATA_EXTENSIONS,
  resolveAllowedExtensions,
  isExcelExtension,
  getFileExtension,
} from '@cornflow-ui/core/utils/fileConstants'
import { unwrapEtlResponse } from '@cornflow-ui/core/utils/etlResponse'
import type {
  DataSource,
  UnreadableFile,
} from '@cornflow-ui/core/composables/create-execution/dataReading'

export interface ProcessingResult {
  instance: Instance | null
  errors: string | null
  rawErrors: ErrorObject[] | null
  success: boolean
  rawData?: Record<string, any> | null
  /** Optional non-blocking message returned by the ETL backend; resolved to current locale. */
  warning?: string | null
}

// Re-exported from `@/utils/etlResponse` so existing imports keep working.
export { unwrapEtlResponse } from '@cornflow-ui/core/utils/etlResponse'

export interface ProcessingState {
  isProcessing: boolean
  processedInstances: Instance[]
  errors: string | null
}

export function useInstanceProcessing() {
  const { t, locale: i18nLocale } = useI18n()
  const store = useGeneralStore()
  // ETL backend injected by the premium `etl` module (§3.7), used through its interface; null
  // if ETL is not enabled.
  const etlBackend = getPremiumEtlBackend()
  const { processFileByPrefix, needsSpecialProcessing } = useFileProcessors()
  // Shared with the master-data uploads: a processed file has to look the same whichever
  // endpoint it is headed for.
  const { preProcessFiles: preProcessFilesForEtl } = useFilePreProcessing()

  // State
  const state = ref<ProcessingState>({
    isProcessing: false,
    processedInstances: [],
    errors: null,
  })

  // Computed
  // What the instance drop zone accepts. A deployment can narrow it through
  // `parameters.instanceFileFormats`: a project that only ever receives Excel gains nothing
  // from offering json and csv, beyond an upload that cannot work. Left unset, this is what
  // it has always been.
  const supportedExtensions = computed(() =>
    resolveAllowedExtensions(
      store.appConfig?.parameters?.instanceFileFormats,
      SUPPORTED_DATA_EXTENSIONS,
    ),
  )
  const canProcessFiles = computed(() => !state.value.isProcessing)
  /** The files are read here, in the browser, and not sent to the ETL backend. */
  const readsInBrowser = computed(
    () =>
      !(
        etlBackend &&
        (store.appConfig.parameters.etl?.enableEtlMetadataAndReview ||
          store.appConfig.parameters.etl?.useEtlBackend)
      ),
  )

  /**
   * Reads each file on its own and returns what it holds, one source per sheet of a workbook,
   * per CSV file or per key of a JSON file, without merging or validating anything. A file that
   * cannot be read does not stop the others: it comes back in `unreadable` with the reason.
   */
  const readSources = async (
    files: File[],
  ): Promise<{ sources: DataSource[]; unreadable: UnreadableFile[] }> => {
    const sources: DataSource[] = []
    const unreadable: UnreadableFile[] = []
    for (const file of files) {
      const extension = getFileExtension(file.name)
      const kind = isExcelExtension(extension)
        ? 'sheet'
        : extension === FILE_EXTENSIONS.CSV
          ? 'file'
          : 'key'
      try {
        const content = await readFile(file, extension)
        const special = needsSpecialProcessing(file.name)
          ? await processFileByPrefix(file, content, extension, store.getSchemaConfig)
          : null
        const instance = special ?? (await createInstanceFromData(content, extension, file))
        const data = instance.data as unknown
        if (typeof data !== 'object' || data === null || Array.isArray(data)) {
          throw new Error(t('createExecution.dataStep.notTables'))
        }
        for (const [name, value] of Object.entries(data)) {
          sources.push({ file: file.name, name, kind, content: value })
        }
      } catch (error: any) {
        unreadable.push({
          file: file.name,
          reason:
            (error instanceof SyntaxError && t('createExecution.dataStep.invalidJson')) ||
            error?.message ||
            String(error || '') ||
            t('projectExecution.steps.step3.loadInstance.fileReadError'),
        })
      }
    }
    return { sources, unreadable }
  }

  /** The instance of `data`, checked against the schema, as `processFiles` returns it. */
  const instanceFromData = async (
    data: Record<string, any>,
  ): Promise<ProcessingResult> => {
    const { Instance } = store.appConfig
    const schemas = store.getSchemaConfig
    const instance = new Instance(
      null,
      data,
      schemas.instanceSchema,
      schemas.instanceChecksSchema,
      store.getSchemaName,
    )
    return validateInstance(instance, 'Instance')
  }

  /**
   * Brings the data from `files`: through the ETL backend when the app sends files to it, read in
   * the browser otherwise. `loadFilterValues` are the values of the load filters
   * (`pickLoadFilterValues`), which go to the ETL with the files.
   */
  const processFiles = async (
    files: File[],
    loadFilterValues: Record<string, unknown> = {},
  ): Promise<ProcessingResult> => {
    if (files.length === 0) {
      return createErrorResult(
        t('projectExecution.steps.step3.loadInstance.noFilesSelectedError'),
        null,
      )
    }

    state.value.isProcessing = true
    state.value.processedInstances = []
    state.value.errors = null

    try {
      if (
        etlBackend &&
        (store.appConfig.parameters.etl.enableEtlMetadataAndReview ||
          store.appConfig.parameters.etl.useEtlBackend)
      ) {
        return await processWithEtlBackend(files, loadFilterValues)
      } else {
        return await processWithFrontend(files)
      }
    } catch (error: any) {
      return createErrorResult(error.message || String(error), null)
    } finally {
      state.value.isProcessing = false
    }
  }

  /**
   * Builds an Instance from a raw ETL backend response: unwraps it, strips `__metadata__`
   * (returning it as `rawData` only when `enableEtlMetadataAndReview` is on), and constructs
   * the Instance from the configured schemas. Shared by processWithEtlBackend and processFromDb.
   */
  const buildInstanceFromEtlResponse = (
    rawResponse: any,
  ): {
    instance: Instance
    rawData: Record<string, any> | null
    warning: string | null
  } => {
    const { data: responseData, warning } = unwrapEtlResponse(
      rawResponse,
      i18nLocale.value,
    )
    const expectMetadataAndReview =
      store.appConfig.parameters.etl.enableEtlMetadataAndReview

    let instanceData = responseData
    let rawData: Record<string, any> | null = null

    if (responseData.__metadata__ && expectMetadataAndReview) {
      instanceData = { ...responseData }
      delete instanceData.__metadata__
      rawData = responseData
    } else if (responseData.__metadata__) {
      instanceData = { ...responseData }
      delete instanceData.__metadata__
    }

    const schemas = store.getSchemaConfig
    const instance = new Instance(
      null,
      instanceData,
      schemas.instanceSchema,
      schemas.instanceChecksSchema,
      store.getSchemaName,
    )

    return { instance, rawData, warning }
  }

  /**
   * Build a standard error result from an ETL backend failure.
   * Prefers the backend's own message, falling back to the generic
   * "unexpected error" i18n string. Shared by processWithEtlBackend
   * and processFromDb to keep their catch blocks identical.
   */
  const buildEtlBackendErrorResult = (error: any): ProcessingResult => {
    const backendMessage =
      (error?.message && String(error.message).trim()) || String(error || '')
    const message =
      backendMessage ||
      t('projectExecution.steps.step3.loadInstance.unexpectedError')
    return createErrorResult(
      formatErrorDetails('Error', [{ instancePath: '', message }], message, t),
      null,
    )
  }

  /**
   * Process files using the ETL backend. Both useEtlBackend and enableEtlMetadataAndReview
   * use the same endpoint (POST /external/etl/). When enableEtlMetadataAndReview is true
   * and the response contains __metadata__, it is stripped from the instance data and
   * returned as rawData so the review flow (switches + POST /etl/update/) can run.
   * When fileProcessors are configured, files are pre-processed before being sent to the ETL.
   */
  const processWithEtlBackend = async (
    files: File[],
    loadFilterValues: Record<string, unknown>,
  ): Promise<ProcessingResult> => {
    try {
      const preprocessed = await preProcessFilesForEtl(files)
      const filesToSend = preprocessed ?? files
      const rawResponse = await etlBackend!.useEtlBackend(
        filesToSend,
        loadFilterValues,
      )
      const { instance, rawData, warning } =
        buildInstanceFromEtlResponse(rawResponse)

      const validationResult = await validateInstance(
        instance,
        'ETL processed instance',
      )
      if (!validationResult.success) {
        return validationResult
      }

      return {
        instance,
        errors: null,
        rawErrors: null,
        success: true,
        ...(rawData ? { rawData } : {}),
        ...(warning ? { warning } : {}),
      }
    } catch (error: any) {
      return buildEtlBackendErrorResult(error)
    }
  }

  /**
   * Load instance data directly from the database via the ETL endpoint (no files), filtered by
   * `loadFilterValues`. Used when `etl.enableLoadFromDb` is on and the user clicks "Get data".
   * Reuses the same metadata/review logic as processWithEtlBackend.
   */
  const processFromDb = async (
    loadFilterValues: Record<string, unknown> = {},
  ): Promise<ProcessingResult> => {
    if (!etlBackend) {
      return createErrorResult(
        t('projectExecution.steps.step3.loadInstance.unexpectedError'),
        null,
      )
    }

    state.value.isProcessing = true
    state.value.processedInstances = []
    state.value.errors = null

    try {
      const rawResponse = await etlBackend.useEtlBackendFromDb(loadFilterValues)
      const { instance, rawData, warning } =
        buildInstanceFromEtlResponse(rawResponse)

      const validationResult = await validateInstance(instance, 'ETL DB instance')
      if (!validationResult.success) {
        return validationResult
      }

      return {
        instance,
        errors: null,
        rawErrors: null,
        success: true,
        ...(rawData ? { rawData } : {}),
        ...(warning ? { warning } : {}),
      }
    } catch (error: any) {
      return buildEtlBackendErrorResult(error)
    } finally {
      state.value.isProcessing = false
    }
  }

  /**
   * Process files using frontend logic
   */
  const processWithFrontend = async (
    files: File[],
  ): Promise<ProcessingResult> => {
    try {
      // Process each file individually
      for (const file of files) {
        const result = await processIndividualFile(file)
        if (!result.success) {
          return result // Return immediately on any file processing error
        }
        if (result.instance) {
          state.value.processedInstances.push(result.instance)
        }
      }

      if (state.value.processedInstances.length === 0) {
        return createErrorResult(
          t('projectExecution.steps.step3.loadInstance.noValidInstancesError'),
          null,
        )
      }

      // Merge instances
      const mergedInstance = await mergeInstances(
        state.value.processedInstances,
      )
      if (!mergedInstance) {
        return createErrorResult(
          t('projectExecution.steps.step3.loadInstance.mergingError'),
          null,
        )
      }

      // Validate the merged instance
      const validationResult = await validateInstance(
        mergedInstance,
        'Merged instance',
      )
      if (!validationResult.success) {
        return validationResult
      }

      return createSuccessResult(mergedInstance)
    } catch (error: any) {
      return createErrorResult(error.message || String(error), null)
    }
  }

  /**
   * Process a single file
   */
  const processIndividualFile = async (
    file: File,
  ): Promise<ProcessingResult> => {
    const extension = getFileExtension(file.name)

    try {
      const fileContent = await readFile(file, extension)

      // Check if this file needs special processing
      if (needsSpecialProcessing(file.name)) {
        const specialInstance = await processFileByPrefix(
          file,
          fileContent,
          extension,
          store.getSchemaConfig,
        )

        if (specialInstance) {
          return createSuccessResult(specialInstance)
        }
      }

      // Standard processing
      const instance = await createInstanceFromData(
        fileContent,
        extension,
        file,
      )
      return createSuccessResult(instance)
    } catch (error: any) {
      // Format error message - if it's already HTML formatted, use it directly
      // Otherwise, format it as a file processing error
      const errorMessage = error.message || String(error)
      const formattedError = formatErrorDetails(
        file.name,
        [{ instancePath: '', message: errorMessage }],
        errorMessage,
        t,
      )
      return createErrorResult(formattedError, null)
    }
  }

  /**
   * Read file content based on extension
   */
  const readFile = (
    file: File,
    extension: string,
  ): Promise<string | ArrayBuffer> => {
    return new Promise((resolve, reject) => {
      const fileReader = new FileReader()

      fileReader.onload = () => resolve(fileReader.result)
      fileReader.onerror = () =>
        reject(
          new Error(
            t('projectExecution.steps.step3.loadInstance.fileReadError'),
          ),
        )

      if (extension === FILE_EXTENSIONS.XLSX) {
        fileReader.readAsArrayBuffer(file)
      } else {
        fileReader.readAsText(file)
      }
    })
  }

  /**
   * Create instance from file data
   */
  const createInstanceFromData = async (
    data: string | ArrayBuffer,
    extension: string,
    file: File,
  ): Promise<Instance> => {
    const { Instance } = store.appConfig
    const schemas = store.getSchemaConfig
    const schemaName = (store.appConfig.parameters as any).schema

    if (isExcelExtension(extension)) {
      return await Instance.fromExcel(
        data,
        schemas.instanceSchema,
        schemaName,
      )
    } else if (extension === FILE_EXTENSIONS.JSON) {
      const jsonData = JSON.parse(data as string)
      return new Instance(
        null,
        jsonData,
        schemas.instanceSchema,
        schemas.instanceChecksSchema,
        schemaName,
      )
    } else if (extension === FILE_EXTENSIONS.CSV) {
      return await Instance.fromCsv(
        data as string,
        file.name,
        schemas.instanceSchema,
        schemas.instanceChecksSchema,
        schemaName,
      )
    }

    throw new Error(
      t('projectExecution.steps.step3.loadInstance.unsupportedFileFormat'),
    )
  }

  /**
   * Merge multiple instances into one
   */
  const mergeInstances = async (
    instances: Instance[],
  ): Promise<Instance | null> => {
    if (instances.length === 0) return null
    if (instances.length === 1) return instances[0]

    const schemas = store.getSchemaConfig
    const allData = instances.map(
      (instance) => instance.data as Record<string, any>,
    )
    const mergedData = mergeInstanceData(allData)

    return new Instance(
      null,
      mergedData,
      schemas.instanceSchema,
      schemas.instanceChecksSchema,
      (store.appConfig.parameters as any).schema as string,
    )
  }

  /**
   * Merge instance data objects
   */
  const mergeInstanceData = (
    dataArray: Record<string, any>[],
  ): Record<string, any> => {
    const mergedData: Record<string, any> = {}
    const allKeys = new Set<string>()

    // Collect all keys
    for (const data of dataArray) {
      for (const key in data) {
        allKeys.add(key)
      }
    }

    // Merge values for each key
    for (const key of allKeys) {
      const values = dataArray
        .filter((data) => data[key] !== undefined)
        .map((data) => data[key])

      if (values.length === 0) {
        continue
      } else if (values.length === 1) {
        mergedData[key] = values[0]
      } else {
        mergedData[key] = mergeValues(values)
      }
    }

    return mergedData
  }

  /**
   * Merge array of values based on their type
   */
  const mergeValues = (values: any[]): any => {
    const firstValue = values[0]

    if (Array.isArray(firstValue)) {
      return values.flat()
    } else if (typeof firstValue === 'object' && firstValue !== null) {
      const merged = {}
      for (const value of values) {
        if (value && typeof value === 'object') {
          Object.assign(merged, value)
        }
      }
      return merged
    } else {
      return values.find((v) => v !== null && v !== undefined) || firstValue
    }
  }

  /**
   * Validate instance and return result
   */
  const validateInstance = async (
    instance: Instance,
    title: string,
  ): Promise<ProcessingResult> => {
    try {
      const errors = await instance.checkSchema()
      if (errors && errors.length > 0) {
        return createErrorResult(
          formatValidationErrorsWithTitle(title, errors, t),
          errors,
        )
      }
      return createSuccessResult(instance)
    } catch (error) {
      return createErrorResult(
        formatErrorDetails(
          t('projectExecution.steps.step3.loadInstance.unexpectedError'),
          [{ instancePath: '', message: error.message }],
          error.message,
          t,
        ),
        null,
      )
    }
  }

  /**
   * Helper to create success result
   */
  const createSuccessResult = (instance: Instance): ProcessingResult => ({
    instance,
    errors: null,
    rawErrors: null,
    success: true,
  })

  /**
   * Helper to create error result
   */
  const createErrorResult = (
    errors: string,
    rawErrors: ErrorObject[] | null = null,
  ): ProcessingResult => {
    state.value.errors = errors
    return {
      instance: null,
      errors,
      rawErrors,
      success: false,
    }
  }

  /**
   * Reset processing state
   */
  const resetState = () => {
    state.value.processedInstances = []
    state.value.errors = null
    state.value.isProcessing = false
  }

  return {
    // State
    state: computed(() => state.value),
    supportedExtensions,
    canProcessFiles,
    readsInBrowser,

    // Methods
    processFiles,
    processFromDb,
    readSources,
    instanceFromData,
    resetState,
  }
}
