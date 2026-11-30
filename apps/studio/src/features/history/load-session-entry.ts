import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import type { QueryClient } from "@tanstack/react-query"
import { notFound } from "@tanstack/react-router"
import { extractionRunsQueryOptions } from "./api/queries"
import { extractionEntries, type HistoryEntry } from "./history-entries"

/**
 * Loads, for the route of a session of an extraction agent, its entry of the agent's history. A
 * session that is not in the person's history, such as one of somebody else, is not found.
 */
export async function loadExtractionEntry(
  queryClient: QueryClient,
  agent: AgentParamsDto,
  agentSessionId: string,
): Promise<HistoryEntry> {
  const runs = await queryClient.query({
    ...extractionRunsQueryOptions(agent),
    staleTime: loaderStaleTime,
  })
  const entry = extractionEntries(runs).find((candidate) => candidate.id === agentSessionId)
  if (!entry) throw notFound()
  return entry
}
