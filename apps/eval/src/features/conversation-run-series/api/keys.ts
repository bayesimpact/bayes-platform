import type {
  ConversationRunSeriesParamsDto,
  ProjectParamsDto,
} from "@bayes-platform/eval-contracts"

const CONVERSATION_RUN_SERIES_QUERY_KEY = ["conversation-run-series"] as const

export const conversationRunSeriesKeys = {
  all: CONVERSATION_RUN_SERIES_QUERY_KEY,
  ofProject: (project: ProjectParamsDto) =>
    [
      ...conversationRunSeriesKeys.all,
      "project",
      project.organizationId,
      project.projectId,
    ] as const,
  /** A series with its stability and its rows. */
  ofSeries: (series: ConversationRunSeriesParamsDto) =>
    [...conversationRunSeriesKeys.all, "series", series.evaluationConversationRunSeriesId] as const,
  detail: (series: ConversationRunSeriesParamsDto) =>
    [...conversationRunSeriesKeys.ofSeries(series), "detail"] as const,
  /** A page of the stability of a series, counted from 0. */
  stability: (series: ConversationRunSeriesParamsDto, page: number) =>
    [...conversationRunSeriesKeys.ofSeries(series), "stability", page] as const,
  /** What each run gave for one row of the stability. */
  record: (series: ConversationRunSeriesParamsDto, key: string) =>
    [...conversationRunSeriesKeys.ofSeries(series), "record", key] as const,
}
