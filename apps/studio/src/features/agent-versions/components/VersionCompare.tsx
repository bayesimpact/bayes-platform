import { ToggleGroup, ToggleGroupItem } from "@bayes-platform/app-ui/components/toggle-group"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { versionStatusOf } from "@/lib/version-status"
import type { CompareMode, VersionComparison } from "../version-comparison"
import { VersionActions } from "./VersionActions"
import { VersionChanges } from "./VersionChanges"
import { VersionStatusBadge } from "./VersionStatusBadge"

export type VersionCompareProps = {
  agent: AgentParamsDto
  comparison: VersionComparison
  /** Whether the person may change the agent, and so act on its versions. */
  canManage: boolean
  onModeChange: (mode: CompareMode) => void
  onClose: () => void
}

const isCompareMode = (value: unknown): value is CompareMode =>
  value === "previous" || value === "production" || value === "draft"

/**
 * The right pane of the history: the version shown and what the person does with it, then what
 * it is compared with (the version before it, the one in production, or the draft), then what
 * changed.
 */
export function VersionCompare({
  agent,
  comparison,
  canManage,
  onModeChange,
  onClose,
}: VersionCompareProps) {
  const { t } = useLingui()
  const { shown, availability, mode, pair, hasDraft } = comparison
  const revision = shown.revision
  const name = shown.name?.trim()
  const beforeRevision = pair?.before.revision
  const afterRevision = pair?.after.revision
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 md:px-6">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Trans comment="A version of an agent's settings, by its number">
              Version {revision}
            </Trans>
            <VersionStatusBadge status={versionStatusOf(shown)} />
          </h3>
          {name ? <p className="truncate text-sm text-muted-foreground">{name}</p> : null}
        </div>
        <VersionActions
          agent={agent}
          comparison={comparison}
          canManage={canManage}
          onClose={onClose}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3 md:px-6">
        <ToggleGroup
          aria-label={t({
            message: "Compare with",
            comment: "The label of the choice of what a version is compared with",
          })}
          variant="outline"
          size="sm"
          spacing={0}
          value={[mode]}
          // A toggle group lets every item go: the comparison stays when the person clicks it again.
          onValueChange={(values) => {
            const [next] = values
            if (isCompareMode(next)) onModeChange(next)
          }}
        >
          <ToggleGroupItem value="previous" disabled={!availability.previous}>
            <Trans>Changes in this version</Trans>
          </ToggleGroupItem>
          <ToggleGroupItem value="production" disabled={!availability.production}>
            <Trans>Compare with production</Trans>
          </ToggleGroupItem>
          {hasDraft ? (
            <ToggleGroupItem value="draft" disabled={!availability.draft}>
              <Trans>Compare with draft</Trans>
            </ToggleGroupItem>
          ) : null}
        </ToggleGroup>
        {pair ? (
          <p className="text-sm text-muted-foreground">
            <Trans>
              Showing changes from version {beforeRevision} to version {afterRevision}.
            </Trans>
          </p>
        ) : null}
      </div>
      <VersionChanges agent={agent} pair={pair} />
    </div>
  )
}
