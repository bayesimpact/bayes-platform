import { pollWhile, startQuery } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { StudioAgentSessionsRoutes } from "@bayes-platform/studio-contracts"
import { type QueryClient, queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { type HistoryAgent, hasPendingExtractionRun } from "../history-entries"
import { historyKeys } from "./keys"

/** While an extraction of the history goes on, its list asks how it goes this often. */
const PENDING_INTERVAL_IN_MILLISECONDS = 5000

/** The person's own playground conversations with a conversation agent, newest first. */
export const conversationsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: historyKeys.conversations(agent.agentId),
    queryFn: async ({ signal }) => {
      const conversations = await apiRequest(StudioAgentSessionsRoutes.getConversations, {
        params: agent,
        signal,
      })
      return [...conversations].sort((first, second) => second.createdAt - first.createdAt)
    },
  })

/**
 * The person's own playground extractions by an extraction agent, newest first. While one goes
 * on, the list asks every 5 s how it goes, so its mark turns once it ends.
 */
export const extractionRunsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: historyKeys.extractionRuns(agent.agentId),
    queryFn: async ({ signal }) => {
      const runs = await apiRequest(StudioAgentSessionsRoutes.getExtractionRuns, {
        params: agent,
        signal,
      })
      return [...runs].sort((first, second) => second.createdAt - first.createdAt)
    },
    refetchInterval: pollWhile(hasPendingExtractionRun, PENDING_INTERVAL_IN_MILLISECONDS),
  })

/**
 * Starts, unawaited, the query of an agent's history, so the sidebar's history loads without
 * blocking the page.
 */
export function prefetchAgentHistory(queryClient: QueryClient, agent: HistoryAgent): void {
  if (agent.type === "conversation") startQuery(queryClient, conversationsQueryOptions(agent))
  else startQuery(queryClient, extractionRunsQueryOptions(agent))
}

/**
 * Refreshes an agent's history, after a session started, changed or was deleted. A mutation returns it from
 * `onSettled`, so its own callbacks, and the page they open, see the new history.
 */
export function invalidateAgentHistory(queryClient: QueryClient, agentId: string): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: historyKeys.agent(agentId) })
}
