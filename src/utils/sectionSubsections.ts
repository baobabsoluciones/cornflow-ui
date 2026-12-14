/**
 * sectionSubsections.ts — The views listed inside a frontend-automation section, besides its
 * tables: first those of the premium modules (`sectionSubsections`), then the app's own
 * (`frontendAutomationSectionSubsections`). Each is served at
 * `/configuration/section/{sectionId}/{path}`; with the same `path` in both, the module's wins.
 */
import appConfig from '@/app/config'
import { getPremiumSectionSubsections } from '@cornflow-ui/core/plugins/extensions'
import {
  isEntryVisibleFor,
  type NavigationViewer,
} from '@cornflow-ui/core/utils/navigationGating'

/** A view inside a section, as the drawer lists it and the subsection page loads it. */
export interface SectionSubsection {
  path: string
  titleKey: string
  icon: string
  component: () => Promise<unknown>
  /** Listed before the section's tables; otherwise after them. */
  beforeTables?: boolean
  roles?: string[]
  schemas?: string[]
}

/** The views of the section `sectionId` that `viewer` may see, in drawer order. */
export function getSectionSubsections(
  sectionId: string,
  viewer: NavigationViewer,
): SectionSubsection[] {
  const app = (appConfig.getFrontendAutomationSectionSubsections(sectionId) ??
    []) as SectionSubsection[]
  return [...getPremiumSectionSubsections(sectionId), ...app].filter((def) =>
    isEntryVisibleFor(def, viewer),
  )
}

/** The view at `path` of the section `sectionId`, or `null` when `viewer` has none there. */
export function findSectionSubsection(
  sectionId: string,
  path: string,
  viewer: NavigationViewer,
): SectionSubsection | null {
  return getSectionSubsections(sectionId, viewer).find((def) => def.path === path) ?? null
}
