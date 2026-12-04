import { agentParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { AGENT_PATH } from "../common/params.dto"
import {
  analyticsCategoryDailyPointsOutputSchema,
  analyticsDailyPointsOutputSchema,
  analyticsRangeQuerySchema,
} from "./analytics.dto"

/**
 * The analytics of an agent's conversations over a period, one point per day:
 * `agent.analytics.read` on the agent.
 */
export const StudioAnalyticsRoutes = {
  /** The conversations started each day: the sessions with a message of their user. */
  getConversationsPerDay: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/analytics/conversations-per-day`,
    params: agentParamsSchema,
    query: analyticsRangeQuerySchema,
    response: analyticsDailyPointsOutputSchema,
  }),
  /** The average number of messages a user sent in a session, each day. */
  getAvgUserQuestionsPerSessionPerDay: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/analytics/avg-user-questions-per-session-per-day`,
    params: agentParamsSchema,
    query: analyticsRangeQuerySchema,
    response: analyticsDailyPointsOutputSchema,
  }),
  /** The conversations each category tagged, each day. */
  getConversationsByCategoryPerDay: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/analytics/conversations-by-category-per-day`,
    params: agentParamsSchema,
    query: analyticsRangeQuerySchema,
    response: analyticsCategoryDailyPointsOutputSchema,
  }),
  /** The sessions opened each day without a message of their user, which no metric counts. */
  getEmptySessionsPerDay: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/analytics/empty-sessions-per-day`,
    params: agentParamsSchema,
    query: analyticsRangeQuerySchema,
    response: analyticsDailyPointsOutputSchema,
  }),
}
