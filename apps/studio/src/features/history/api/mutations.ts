import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import {
  StudioAgentSessionsRoutes,
  StudioCsvExtractionsRoutes,
} from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import type { HistoryEntry } from "../history-entries"
import { invalidateAgentHistory } from "./queries"

/** The entry of the history to delete: its kind picks the route. */
export type DeletedEntry = Pick<HistoryEntry, "kind" | "id">

/** Deletes a playground session of the person's history, and refreshes the history. */
export function useDeleteHistoryEntry(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (entry: DeletedEntry) => {
      const params = { ...agent, agentSessionId: entry.id }
      switch (entry.kind) {
        case "conversation":
          return apiRequest(StudioAgentSessionsRoutes.deleteConversation, { params })
        case "extraction":
          return apiRequest(StudioAgentSessionsRoutes.deleteExtractionRun, { params })
        case "csv":
          return apiRequest(StudioCsvExtractionsRoutes.deleteOne, {
            params: { ...agent, agentCsvExtractionRunId: entry.id },
          })
        default:
          return entry.kind satisfies never
      }
    },
    // The entry's own queries go with it, or a step back in the browser would show it again: its
    // id, a UUID, is in each of their keys, whichever feature owns them.
    onSuccess: (_, entry) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey.includes(entry.id) })
    },
    onSettled: () => invalidateAgentHistory(queryClient, agent.agentId),
  })
}
