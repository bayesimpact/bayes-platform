import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto, AnalyticsRangeDto } from "@bayes-platform/studio-contracts"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import {
  averageQuestionsPerDayQueryOptions,
  conversationsByCategoryQueryOptions,
  conversationsPerDayQueryOptions,
  emptySessionsPerDayQueryOptions,
} from "./api/queries"

/**
 * Loads the analytics of an agent over a period, its four metrics at once. A person who may not
 * read them finds no page.
 */
export function loadAgentAnalytics(
  queryClient: QueryClient,
  agent: AgentParamsDto,
  range: AnalyticsRangeDto,
) {
  const staleTime = loaderStaleTime
  return orNotFound(() =>
    Promise.all([
      queryClient.query({ ...conversationsPerDayQueryOptions(agent, range), staleTime }),
      queryClient.query({ ...averageQuestionsPerDayQueryOptions(agent, range), staleTime }),
      queryClient.query({ ...conversationsByCategoryQueryOptions(agent, range), staleTime }),
      queryClient.query({ ...emptySessionsPerDayQueryOptions(agent, range), staleTime }),
    ]),
  )
}
