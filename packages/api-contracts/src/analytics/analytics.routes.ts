import type { ResponseData } from "../generic"
import { defineRoute } from "../helpers"
import type {
  AnalyticsCategoryChangeDto,
  AnalyticsCategoryDailyPointDto,
  AnalyticsDailyPointDto,
} from "./analytics.dto"

/** Query: `startAt`, `endAt`, optional `agentId` — Unix ms (see `ProjectAnalyticsRequestDto`). */
export const AnalyticsRoutes = {
  getConversationsPerDay: defineRoute<ResponseData<AnalyticsDailyPointDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/analytics/conversations-per-day",
  }),

  getAvgUserQuestionsPerSessionPerDay: defineRoute<ResponseData<AnalyticsDailyPointDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/analytics/avg-user-questions-per-session-per-day",
  }),

  /** Sessions opened without any user message, left out of the conversations. */
  getEmptySessionsPerDay: defineRoute<ResponseData<AnalyticsDailyPointDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/analytics/empty-sessions-per-day",
  }),
}

/** Per-agent conversation metrics; query: `startAt`, `endAt` — Unix ms. */
export const AgentAnalyticsRoutes = {
  getConversationsPerDay: defineRoute<ResponseData<AnalyticsDailyPointDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/agents/:agentId/analytics/conversations-per-day",
  }),

  getAvgUserQuestionsPerSessionPerDay: defineRoute<ResponseData<AnalyticsDailyPointDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/agents/:agentId/analytics/avg-user-questions-per-session-per-day",
  }),

  getConversationsByCategoryPerDay: defineRoute<ResponseData<AnalyticsCategoryDailyPointDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/agents/:agentId/analytics/conversations-by-category-per-day",
  }),

  /** The changes of name or description of the categories of the agent during the period. */
  getCategoryChanges: defineRoute<ResponseData<AnalyticsCategoryChangeDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/agents/:agentId/analytics/category-changes",
  }),

  /** Sessions opened without any user message, left out of the conversations. */
  getEmptySessionsPerDay: defineRoute<ResponseData<AnalyticsDailyPointDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/agents/:agentId/analytics/empty-sessions-per-day",
  }),
}
