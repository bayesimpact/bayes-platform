import type {
  ConversationRunSeriesParamsDto,
  ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { loaderStaleTime, startQuery } from "@bayes-platform/frontend-lib"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import type { RunSeriesSearch } from "@/lib/run-series-search"
import {
  conversationRunSeriesQueryOptions,
  conversationRunSeriesRecordQueryOptions,
  conversationRunSeriesStabilityQueryOptions,
} from "./api/queries"

/**
 * Loads a series' page: the series, and the page of its stability the URL names. The record whose
 * sheet the URL opens starts loading too, without holding the page back. A series of another
 * dataset, or of another agent, is not found: the page shows one agent's series.
 */
export async function loadConversationRunSeries(
  queryClient: QueryClient,
  series: ConversationRunSeriesParamsDto,
  { datasetId, agentId }: { datasetId: string; agentId: string },
  { page, record }: RunSeriesSearch = {},
) {
  if (record) startQuery(queryClient, conversationRunSeriesRecordQueryOptions(series, record))
  const [loaded] = await orNotFound(() =>
    Promise.all([
      queryClient.query({
        ...conversationRunSeriesQueryOptions(series),
        staleTime: loaderStaleTime,
      }),
      queryClient.query({
        ...conversationRunSeriesStabilityQueryOptions(series, page ?? 0),
        staleTime: loaderStaleTime,
      }),
    ]),
  )
  return loaded.evaluationConversationDatasetId === datasetId && loaded.agentId === agentId
}

/** The params of a series' routes, from a project's. */
export const conversationRunSeriesParamsOf = (
  project: ProjectParamsDto,
  seriesId: string,
): ConversationRunSeriesParamsDto => ({
  organizationId: project.organizationId,
  projectId: project.projectId,
  evaluationConversationRunSeriesId: seriesId,
})
