import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"

/**
 * Where a version of an agent's settings stands, as the Studio of apps/web tells them apart: the
 * draft, which nobody outside the playground runs, the version in production, and the others.
 */
export type VersionStatus = "draft" | "production" | "saved"

/** The status of a version; one no longer listed counts as a saved one. */
export function versionStatusOf(
  version: Pick<AgentVersionOutputDto, "isDraft" | "isProduction"> | undefined,
): VersionStatus {
  if (version?.isDraft) return "draft"
  return version?.isProduction ? "production" : "saved"
}

/**
 * The colours of a version where it is named, those of the badges of the Studio of apps/web: the
 * draft in amber, as a warning that it is not published, and production in green. The app has no
 * warning or success token yet: it takes these colours of Tailwind's palette, and names them
 * here once.
 */
export const VERSION_BADGE_CLASSES = {
  draft:
    "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  production:
    "border-green-300 bg-green-100 text-green-800 dark:border-green-800 dark:bg-green-900/40 dark:text-green-300",
  saved: "border-border text-muted-foreground",
} satisfies Record<VersionStatus, string>

/** A text about the draft, in the draft's amber, such as where the settings were just saved. */
export const DRAFT_TEXT_CLASSES = "text-amber-700 dark:text-amber-400"

/**
 * What a version's mark adds where it is a button: under the pointer, and while its menu is
 * open, it keeps its own colour, a shade deeper, where a plain button turns grey.
 */
export const VERSION_HOVER_CLASSES = {
  draft:
    "hover:bg-amber-200 hover:text-amber-900 aria-expanded:bg-amber-200 aria-expanded:text-amber-900 dark:hover:bg-amber-900/60 dark:hover:text-amber-200 dark:aria-expanded:bg-amber-900/60 dark:aria-expanded:text-amber-200",
  production:
    "hover:bg-green-200 hover:text-green-900 aria-expanded:bg-green-200 aria-expanded:text-green-900 dark:hover:bg-green-900/60 dark:hover:text-green-200 dark:aria-expanded:bg-green-900/60 dark:aria-expanded:text-green-200",
  saved:
    "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
} satisfies Record<VersionStatus, string>

/** A text about the version in production, in its green. */
export const PRODUCTION_TEXT_CLASSES = "text-green-700 dark:text-green-400"

/** The colour of a line drawn around what a version runs. */
export const VERSION_LINE_CLASSES = {
  // Half see-through: the line frames the page without weighing on it.
  draft: "border-amber-400/50 dark:border-amber-700/50",
  production: "border-green-400/50 dark:border-green-700/50",
  saved: "border-border",
} satisfies Record<VersionStatus, string>
