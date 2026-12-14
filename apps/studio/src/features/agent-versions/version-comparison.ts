import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"

/**
 * What the version shown is compared with: the version before it, the one in production, or the
 * draft.
 */
export type CompareMode = "previous" | "production" | "draft"

/**
 * Why a version cannot leave the history: the one in production is what the agent runs, the
 * newest one is what the next draft starts from, and the draft of an agent with no saved version
 * is its only settings. The API refuses all three.
 */
export type DeleteBlocker = "production" | "latest" | "neverSaved"

export type VersionComparison = {
  /** The version the history shows. */
  shown: AgentVersionOutputDto
  /** Whether it is the newest one: there is nothing newer to restore it over. */
  isLatest: boolean
  deleteBlocker: DeleteBlocker | null
  hasDraft: boolean
  production: AgentVersionOutputDto | undefined
  /** Which comparisons the version shown has. */
  availability: Record<CompareMode, boolean>
  /** The comparison asked, or the first one the version has when it lacks that one. */
  mode: CompareMode
  /** The two versions the diff reads, older first; `null` when there is nothing to compare. */
  pair: { before: AgentVersionOutputDto; after: AgentVersionOutputDto } | null
}

/** Tried in order when the version shown lacks the comparison asked. */
const MODE_FALLBACKS: CompareMode[] = ["previous", "production", "draft"]

/**
 * What the two panes of the history show, from the versions (the draft first, then the saved
 * ones, newest first), the revision asked and the comparison asked. With no revision asked, or
 * one that is gone, the history shows the draft, else the newest saved version. `null` while the
 * agent has no version.
 */
export function compareVersions(
  versions: AgentVersionOutputDto[],
  shownRevision: number | null,
  askedMode: CompareMode,
): VersionComparison | null {
  const [latest] = versions
  if (!latest) return null
  const draft = latest.isDraft ? latest : undefined
  const production = versions.find((version) => version.isProduction)
  const askedIndex = versions.findIndex((version) => version.revision === shownRevision)
  const index = askedIndex === -1 ? 0 : askedIndex
  const shown = versions[index] ?? latest
  const previous = versions[index + 1]

  // The draft is compared with only when it is newer than the version shown: the diff would
  // run backwards otherwise. Production can sit below newer versions, and compares with any.
  const availability = {
    previous: previous !== undefined,
    production: production !== undefined && production.revision !== shown.revision,
    draft: draft !== undefined && shown.revision < draft.revision,
  } satisfies Record<CompareMode, boolean>
  const mode = availability[askedMode]
    ? askedMode
    : (MODE_FALLBACKS.find((candidate) => availability[candidate]) ?? "previous")

  const other = mode === "previous" ? previous : mode === "draft" ? draft : production
  const pair =
    other && availability[mode]
      ? other.revision < shown.revision
        ? { before: other, after: shown }
        : { before: shown, after: other }
      : null

  const hasSavedVersion = versions.some((version) => !version.isDraft)
  const deleteBlocker: DeleteBlocker | null = shown.isDraft
    ? hasSavedVersion
      ? null
      : "neverSaved"
    : shown.isProduction
      ? "production"
      : shown.revision === latest.revision
        ? "latest"
        : null

  return {
    shown,
    isLatest: shown.revision === latest.revision,
    deleteBlocker,
    hasDraft: draft !== undefined,
    production,
    availability,
    mode,
    pair,
  }
}
