import type { AnalyticsRangeDto } from "@bayes-platform/studio-contracts"

/** The metrics the analytics of an agent read, each on its own route. */
export type AnalyticsMetric =
  | "conversations"
  | "average-questions"
  | "categories"
  | "empty-sessions"

export const analyticsKeys = {
  all: ["analytics"] as const,
  /** Everything read about the analytics of one agent. */
  agent: (agentId: string) => [...analyticsKeys.all, agentId] as const,
  /** One metric of an agent over a period. */
  metric: (agentId: string, metric: AnalyticsMetric, range: AnalyticsRangeDto) =>
    [...analyticsKeys.agent(agentId), metric, range.startAt, range.endAt] as const,
}
