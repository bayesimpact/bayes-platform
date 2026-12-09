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
  /** Every page of the stability of a series. */
  stabilityPages: (series: ConversationRunSeriesParamsDto) =>
    [...conversationRunSeriesKeys.ofSeries(series), "stability"] as const,
  /** A page of the stability of a series, counted from 0. */
  stability: (series: ConversationRunSeriesParamsDto, page: number) =>
    [...conversationRunSeriesKeys.stabilityPages(series), page] as const,
  /** What each run gave for every row of the stability. */
  records: (series: ConversationRunSeriesParamsDto) =>
    [...conversationRunSeriesKeys.ofSeries(series), "record"] as const,
  /** What each run gave for one row of the stability. */
  record: (series: ConversationRunSeriesParamsDto, key: string) =>
    [...conversationRunSeriesKeys.records(series), key] as const,
}
