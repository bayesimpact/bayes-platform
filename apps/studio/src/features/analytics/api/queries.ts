import {
  type AgentParamsDto,
  type AnalyticsRangeDto,
  StudioAnalyticsRoutes,
} from "@bayes-platform/studio-contracts"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { analyticsKeys } from "./keys"

/** The conversations an agent had each day of a period. */
export const conversationsPerDayQueryOptions = (agent: AgentParamsDto, range: AnalyticsRangeDto) =>
  queryOptions({
    queryKey: analyticsKeys.metric(agent.agentId, "conversations", range),
    queryFn: ({ signal }) =>
      apiRequest(StudioAnalyticsRoutes.getConversationsPerDay, {
        params: agent,
        query: range,
        signal,
      }),
  })

/** The average number of messages a user sent in a session with an agent, each day of a period. */
export const averageQuestionsPerDayQueryOptions = (
  agent: AgentParamsDto,
  range: AnalyticsRangeDto,
) =>
  queryOptions({
    queryKey: analyticsKeys.metric(agent.agentId, "average-questions", range),
    queryFn: ({ signal }) =>
      apiRequest(StudioAnalyticsRoutes.getAvgUserQuestionsPerSessionPerDay, {
        params: agent,
        query: range,
        signal,
      }),
  })

/** The conversations of an agent each category tagged, each day of a period. */
export const conversationsByCategoryQueryOptions = (
  agent: AgentParamsDto,
  range: AnalyticsRangeDto,
) =>
  queryOptions({
    queryKey: analyticsKeys.metric(agent.agentId, "categories", range),
    queryFn: ({ signal }) =>
      apiRequest(StudioAnalyticsRoutes.getConversationsByCategoryPerDay, {
        params: agent,
        query: range,
        signal,
      }),
  })

/** The sessions opened with an agent without a message of their user, each day of a period. */
export const emptySessionsPerDayQueryOptions = (agent: AgentParamsDto, range: AnalyticsRangeDto) =>
  queryOptions({
    queryKey: analyticsKeys.metric(agent.agentId, "empty-sessions", range),
    queryFn: ({ signal }) =>
      apiRequest(StudioAnalyticsRoutes.getEmptySessionsPerDay, {
        params: agent,
        query: range,
        signal,
      }),
  })
