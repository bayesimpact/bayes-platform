import { useSuspenseQuery } from "@tanstack/react-query"
import { conversationsQueryOptions, extractionRunsQueryOptions } from "../api/queries"
import {
  conversationEntries,
  extractionEntries,
  type HistoryAgent,
  type HistoryEntry,
} from "../history-entries"

/** A conversation agent's history, from the query the agent's route prefetched. */
export function useConversationEntries(agent: HistoryAgent): HistoryEntry[] {
  const { data } = useSuspenseQuery(conversationsQueryOptions(agent))
  return conversationEntries(data)
}

/** An extraction agent's history, from the query the agent's route prefetched. */
export function useExtractionEntries(agent: HistoryAgent): HistoryEntry[] {
  const { data } = useSuspenseQuery(extractionRunsQueryOptions(agent))
  return extractionEntries(data)
}
