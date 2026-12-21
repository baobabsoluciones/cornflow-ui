/**
 * How the status of the data checks reads, the same wherever it shows (the header of the review,
 * the launch panel): an icon, a tone and a text, never the colour alone.
 */
import type { CheckResult } from './checkResults'
import type { ChecksStatus } from './useExecutionDraft'

type Translate = (key: string, named?: Record<string, unknown>, plural?: number) => string

export type ChecksTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

export interface ChecksStatusText {
  tone: ChecksTone
  icon: string
  /** Queued or running: a spinner instead of the icon. */
  busy: boolean
  /** The status in a few words ("2 errors · 1 warning worth a look"). */
  title: string
}

const TONES: Record<ChecksStatus, ChecksTone> = {
  none: 'neutral',
  queued: 'primary',
  running: 'primary',
  ok: 'success',
  warnings: 'warning',
  errors: 'danger',
  stale: 'warning',
  failed: 'danger',
  timeout: 'danger',
}

const ICONS: Record<ChecksStatus, string> = {
  none: 'mdi-shield-search',
  queued: 'mdi-timer-sand',
  running: 'mdi-loading',
  ok: 'mdi-check-circle',
  warnings: 'mdi-alert',
  errors: 'mdi-alert-circle',
  stale: 'mdi-history',
  failed: 'mdi-alert-octagon-outline',
  timeout: 'mdi-timer-alert-outline',
}

/** Rows found by the checks of a kind. */
export const findingsCount = (results: CheckResult[], kind: CheckResult['kind']) =>
  results.filter((r) => r.kind === kind).reduce((n, r) => n + r.records.length, 0)

/** The results describe the data on screen: the last run finished and nothing changed since. */
export const checksAreCurrent = (status: ChecksStatus) =>
  status === 'ok' || status === 'warnings' || status === 'errors'

/** The checks are on their way or have to run again: what they will say is not known yet. */
export const checksArePending = (status: ChecksStatus) =>
  status === 'queued' || status === 'running' || status === 'stale'

export function checksStatusText(
  status: ChecksStatus,
  results: CheckResult[],
  t: Translate,
): ChecksStatusText {
  const errors = findingsCount(results, 'error')
  const warnings = findingsCount(results, 'warning')
  const warningsText = t('createExecution.checks.warnings', { count: warnings }, warnings)
  let title: string
  switch (status) {
    case 'queued':
      title = t('createExecution.checks.queued')
      break
    case 'running':
      title = t('createExecution.checks.running')
      break
    case 'ok':
      title = t('createExecution.checks.ok')
      break
    case 'warnings':
      title = warningsText
      break
    case 'errors': {
      const errorsText = t('createExecution.checks.errors', { count: errors }, errors)
      title = warnings ? `${errorsText} · ${warningsText}` : errorsText
      break
    }
    case 'stale':
      title = t('createExecution.checks.stale')
      break
    case 'failed':
      title = t('createExecution.checks.failed')
      break
    case 'timeout':
      title = t('createExecution.checks.timeout')
      break
    default:
      title = t('createExecution.checks.none')
  }
  return {
    tone: TONES[status],
    icon: ICONS[status],
    busy: status === 'queued' || status === 'running',
    title,
  }
}
