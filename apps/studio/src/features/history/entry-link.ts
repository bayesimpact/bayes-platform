import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { linkOptions } from "@tanstack/react-router"
import { agentParamsOf } from "@/lib/agent-params"
import type { HistoryEntry } from "./history-entries"

/** Where an entry of the history opens, for a link or a navigation: the page of its session. */
export function entryLinkOptions(agent: AgentParamsDto, entry: Pick<HistoryEntry, "id">) {
  return linkOptions({
    to: "/o/$organizationId/p/$projectId/a/$agentId/as/$agentSessionId",
    params: { ...agentParamsOf(agent), agentSessionId: entry.id },
  })
}
