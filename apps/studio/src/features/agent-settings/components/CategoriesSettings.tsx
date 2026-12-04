import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { agentVersionsQueryOptions } from "@/features/conversation"
import { sessionCategoriesQueryOptions } from "../api/queries"
import { CategoriesForm } from "./CategoriesForm"
import { TabLoadState } from "./TabLoadState"

export type CategoriesSettingsProps = {
  agent: AgentParamsDto
  /** What the person ticked and did not save yet, which the sheet keeps. */
  draft: string[] | undefined
  onDraftChange: (draft: string[] | undefined) => void
  isDisabled: boolean
}

/**
 * The body of the categories sheet: the workspace's categories, ticked as the agent's newest
 * version reads them, once both are read.
 */
export function CategoriesSettings({
  agent,
  draft,
  onDraftChange,
  isDisabled,
}: CategoriesSettingsProps) {
  // useQuery: the sheet waits for its data with its own skeleton, over a page that goes on.
  const categories = useQuery(sessionCategoriesQueryOptions(agent))
  const versions = useQuery(agentVersionsQueryOptions(agent))
  if (!categories.data || !versions.data) {
    return (
      <TabLoadState
        isPending={
          categories.isPending || categories.isFetching || versions.isPending || versions.isFetching
        }
        failure={<Trans>The categories of this workspace could not load.</Trans>}
        onRetry={() => {
          if (!categories.data) void categories.refetch()
          if (!versions.data) void versions.refetch()
        }}
      />
    )
  }
  // The versions come draft first: each one reads the categories the agent holds now.
  const [newest] = versions.data
  if (!newest) {
    // An agent without a version has nothing to edit yet, which is no failure.
    return (
      <p className="py-2 text-sm text-muted-foreground">
        <Trans>This agent has no settings yet.</Trans>
      </p>
    )
  }
  if (categories.data.length === 0) {
    return (
      <p className="py-2 text-sm text-muted-foreground">
        <Trans>This workspace has no session category yet.</Trans>
      </p>
    )
  }
  return (
    <CategoriesForm
      agent={agent}
      categories={categories.data}
      savedIds={newest.projectAgentSessionCategoryIds}
      usedIds={newest.usedProjectAgentSessionCategoryIds}
      draft={draft}
      onDraftChange={onDraftChange}
      isDisabled={isDisabled}
    />
  )
}
