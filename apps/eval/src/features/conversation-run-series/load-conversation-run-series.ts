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
 * Loads a series' page: the series, and the first page of its stability, whose figures every page
 * shows. The page of its records the URL names, and the record whose sheet it opens, start loading
 * too, without holding the page back. A series of another dataset, or of another agent, is not
 * found: the page shows one agent's series.
 */
export async function loadConversationRunSeries(
  queryClient: QueryClient,
  series: ConversationRunSeriesParamsDto,
  { datasetId, agentId }: { datasetId: string; agentId: string },
  { page, record }: RunSeriesSearch = {},
) {
  if (page) startQuery(queryClient, conversationRunSeriesStabilityQueryOptions(series, page))
  if (record) startQuery(queryClient, conversationRunSeriesRecordQueryOptions(series, record))
  const [loaded] = await orNotFound(() =>
    Promise.all([
      queryClient.query({
        ...conversationRunSeriesQueryOptions(series),
        staleTime: loaderStaleTime,
      }),
      queryClient.query({
        ...conversationRunSeriesStabilityQueryOptions(series, 0),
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
