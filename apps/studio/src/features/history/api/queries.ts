import { pollWhile, startQuery } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto, AgentSessionParamsDto } from "@bayes-platform/studio-contracts"
import {
  StudioAgentSessionsRoutes,
  StudioExtractionsRoutes,
} from "@bayes-platform/studio-contracts"
import { type QueryClient, queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { type HistoryAgent, hasPendingCsvRun, hasPendingExtractionRun } from "../history-entries"
import { historyKeys } from "./keys"

/** While an extraction of the history goes on, its list asks how it goes this often. */
const PENDING_INTERVAL_IN_MILLISECONDS = 5000

/**
 * The person's own playground conversations with a conversation agent, the one that changed last
 * first: a conversation picked up again comes back to the top.
 */
export const conversationsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: historyKeys.conversations(agent.agentId),
    queryFn: async ({ signal }) => {
      const conversations = await apiRequest(StudioAgentSessionsRoutes.getConversations, {
        params: agent,
        signal,
      })
      return [...conversations].sort((first, second) => second.updatedAt - first.updatedAt)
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
 * The sub-sessions of a playground conversation, where its relay sub-agents fill their forms
 * in. Its key sits under the agent's history, which a reply refreshes when it ends.
 */
export const subSessionsQueryOptions = (conversation: AgentSessionParamsDto) =>
  queryOptions({
    queryKey: historyKeys.subSessions(conversation.agentId, conversation.agentSessionId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSessionsRoutes.getSubSessions, { params: conversation, signal }),
  })

/** The person's own playground extractions of a CSV file, polled as the above. */
export const csvExtractionRunsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: historyKeys.csvExtractionRuns(agent.agentId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSessionsRoutes.getCsvExtractionRuns, { params: agent, signal }),
    refetchInterval: pollWhile(hasPendingCsvRun, PENDING_INTERVAL_IN_MILLISECONDS),
  })

/**
 * The documents the person uploaded for an extraction agent's playground, newest first: the
 * history names a CSV run by its file, and a new extraction offers them again. It lives here
 * rather than in `features/extraction`, which imports this feature: the history needs it, and
 * the other way round would make the two features import each other.
 */
export const extractionDocumentsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: historyKeys.extractionDocuments(agent.agentId),
    queryFn: async ({ signal }) => {
      const documents = await apiRequest(StudioExtractionsRoutes.getMyDocuments, {
        params: agent,
        signal,
      })
      return [...documents].sort((first, second) => second.createdAt - first.createdAt)
    },
  })

/**
 * Starts, unawaited, the queries of an agent's history, so the sidebar's history loads without
 * blocking the page: one for a conversation agent, three for an extraction agent.
 */
export function prefetchAgentHistory(queryClient: QueryClient, agent: HistoryAgent): void {
  if (agent.type === "conversation") {
    startQuery(queryClient, conversationsQueryOptions(agent))
    return
  }
  startQuery(queryClient, extractionRunsQueryOptions(agent))
  startQuery(queryClient, csvExtractionRunsQueryOptions(agent))
  startQuery(queryClient, extractionDocumentsQueryOptions(agent))
}

/**
 * Refreshes an agent's history, after a session started, changed or was deleted. A mutation returns it from
 * `onSettled`, so its own callbacks, and the page they open, see the new history.
 */
export function invalidateAgentHistory(queryClient: QueryClient, agentId: string): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: historyKeys.agent(agentId) })
}
