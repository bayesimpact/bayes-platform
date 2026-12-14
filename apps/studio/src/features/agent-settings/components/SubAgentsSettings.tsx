import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { subAgentsQueryOptions } from "../api/queries"
import type { SubAgentCandidate } from "../sub-agents"
import { SubAgentsForm } from "./SubAgentsForm"
import { TabLoadState } from "./TabLoadState"

export type SubAgentsSettingsProps = {
  agent: AgentParamsDto
  candidates: SubAgentCandidate[]
  isDisabled: boolean
}

/** The sub-agents tab: the form of the sub-agents, once they are read. */
export function SubAgentsSettings({ agent, candidates, isDisabled }: SubAgentsSettingsProps) {
  // useQuery: the tab waits for its list with its own skeleton, beside a page that goes on.
  const subAgents = useQuery(subAgentsQueryOptions(agent))
  if (!subAgents.data) {
    return (
      <TabLoadState
        isPending={subAgents.isPending || subAgents.isFetching}
        failure={<Trans>The sub-agents of this agent could not load.</Trans>}
        onRetry={() => void subAgents.refetch()}
      />
    )
  }
  return (
    <SubAgentsForm
      agent={agent}
      saved={subAgents.data}
      candidates={candidates}
      isDisabled={isDisabled}
    />
  )
}
