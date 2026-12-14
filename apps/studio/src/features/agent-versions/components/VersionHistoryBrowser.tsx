import { Button } from "@bayes-platform/app-ui/components/button"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { agentVersionsQueryOptions } from "@/features/conversation"
import { type CompareMode, compareVersions } from "../version-comparison"
import { VersionCompare } from "./VersionCompare"
import { VersionList } from "./VersionList"

export type VersionHistoryBrowserProps = {
  agent: AgentParamsDto
  /** The revision the history opens on; `null` opens it on the newest version. */
  initialRevision: number | null
  /** Whether the person may change the agent, and so act on its versions. */
  canManage: boolean
  onClose: () => void
}

/**
 * The two panes of the history: the versions on the left, the one shown on the right. It starts
 * from the revision asked at each opening, and compares with production first, as the Studio of
 * apps/web does.
 */
export function VersionHistoryBrowser({
  agent,
  initialRevision,
  canManage,
  onClose,
}: VersionHistoryBrowserProps) {
  // useQuery: the history shows over a page that must not wait for it, with its own skeleton
  // and its own failure.
  const versions = useQuery(agentVersionsQueryOptions(agent))
  const [shownRevision, setShownRevision] = useState(initialRevision)
  const [mode, setMode] = useState<CompareMode>("production")
  const comparison = compareVersions(versions.data ?? [], shownRevision, mode)
  if (!versions.data) {
    return versions.isPending || versions.isFetching ? (
      <div aria-busy="true" className="flex flex-col gap-3 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    ) : (
      <div role="alert" className="flex flex-col items-start gap-2 p-6 text-sm">
        <p className="text-muted-foreground">
          <Trans>Failed to load version history</Trans>
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => void versions.refetch()}>
          <Trans>Try again</Trans>
        </Button>
      </div>
    )
  }
  // No version is no failure: the agent has nothing to compare yet.
  if (!comparison) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        <Trans>This agent has no version yet.</Trans>
      </p>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <VersionList
        versions={versions.data}
        shownRevision={comparison.shown.revision}
        onShow={setShownRevision}
      />
      <VersionCompare
        agent={agent}
        comparison={comparison}
        canManage={canManage}
        onModeChange={setMode}
        onClose={onClose}
      />
    </div>
  )
}
