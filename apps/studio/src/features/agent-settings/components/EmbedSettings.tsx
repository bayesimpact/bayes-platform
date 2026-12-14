import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { embedConfigQueryOptions } from "../api/queries"
import type { EmbedFormValues } from "../embed-form"
import { EmbedForm } from "./EmbedForm"
import { TabLoadState } from "./TabLoadState"

export type EmbedSettingsProps = {
  agent: AgentParamsDto
  agentName: string
  /** What the person changed and did not save yet, which the sheet keeps. */
  draft: EmbedFormValues | undefined
  onDraftChange: (draft: EmbedFormValues | undefined) => void
  isDisabled: boolean
}

/** The body of the Embed sheet: the form of how the agent is embedded, once it is read. */
export function EmbedSettings({
  agent,
  agentName,
  draft,
  onDraftChange,
  isDisabled,
}: EmbedSettingsProps) {
  // useQuery: the sheet waits for its data with its own skeleton, over a page that goes on.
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
    <EmbedForm
      agent={agent}
      agentName={agentName}
      config={config.data}
      draft={draft}
      onDraftChange={onDraftChange}
      isDisabled={isDisabled}
    />
  )
}
