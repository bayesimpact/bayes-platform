import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { embedConfigQueryOptions } from "../api/queries"
import { EmbedForm } from "./EmbedForm"
import { TabLoadState } from "./TabLoadState"

export type EmbedSettingsProps = {
  agent: AgentParamsDto
  agentName: string
  isDisabled: boolean
}

/** The Embed tab: the form of how the agent is embedded, once it is read. */
export function EmbedSettings({ agent, agentName, isDisabled }: EmbedSettingsProps) {
  // useQuery: the tab waits for its data with its own skeleton, beside a page that goes on.
  const config = useQuery(embedConfigQueryOptions(agent))
  if (!config.data) {
    return (
      <TabLoadState
        isPending={config.isPending || config.isFetching}
        failure={<Trans>The embed settings of this agent could not load.</Trans>}
        onRetry={() => void config.refetch()}
      />
    )
  }
  return (
    <EmbedForm agent={agent} agentName={agentName} config={config.data} isDisabled={isDisabled} />
  )
}
