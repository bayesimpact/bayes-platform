import type { RootState } from "@/common/store"
import type { AsyncData } from "@/common/store/async-data-status"
import type {
  AnalyticsCategoryChange,
  AnalyticsCategoryDailyPoint,
  AnalyticsDailyPoint,
} from "../project/analytics.models"

export const selectAgentAnalyticsConversationsPerDay = (
  state: RootState,
): AsyncData<AnalyticsDailyPoint[]> => state.agentAnalytics.conversationsPerDay

export const selectAgentAnalyticsAvgUserQuestionsPerSessionPerDay = (
  state: RootState,
): AsyncData<AnalyticsDailyPoint[]> => state.agentAnalytics.avgUserQuestionsPerSessionPerDay

export const selectAgentAnalyticsConversationsByCategoryPerDay = (
  state: RootState,
): AsyncData<AnalyticsCategoryDailyPoint[]> => state.agentAnalytics.conversationsByCategoryPerDay

export const selectAgentAnalyticsEmptySessionsPerDay = (
  state: RootState,
): AsyncData<AnalyticsDailyPoint[]> => state.agentAnalytics.emptySessionsPerDay

export const selectAgentAnalyticsCategoryChanges = (
  state: RootState,
): AsyncData<AnalyticsCategoryChange[]> => state.agentAnalytics.categoryChanges
