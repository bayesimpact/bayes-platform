import { Trans } from "@lingui/react/macro"
import type { HistoryAgent } from "../history-entries"
import { useFinishedRunToasts } from "../hooks/use-finished-run-toasts"
import { useConversationEntries, useExtractionEntries } from "../hooks/use-history-entries"
import { HistoryList } from "./HistoryList"

export type AgentHistoryProps = {
  agent: HistoryAgent
}

/**
 * The sidebar's history: the person's playground conversations with a conversation agent, their
 * playground extractions with the other kind.
 */
export function AgentHistory({ agent }: AgentHistoryProps) {
  return agent.type === "conversation" ? (
    <ConversationHistory agent={agent} />
  ) : (
    <ExtractionHistory agent={agent} />
  )
}

function ConversationHistory({ agent }: AgentHistoryProps) {
  const entries = useConversationEntries(agent)
  return (
    <HistoryList
      agent={agent}
      entries={entries}
      empty={<Trans>No playground conversations yet</Trans>}
    />
  )
}

function ExtractionHistory({ agent }: AgentHistoryProps) {
  const entries = useExtractionEntries(agent)
  useFinishedRunToasts(agent, entries)
  return (
    <HistoryList
      agent={agent}
      entries={entries}
      empty={<Trans>No playground extractions yet</Trans>}
    />
  )
}
