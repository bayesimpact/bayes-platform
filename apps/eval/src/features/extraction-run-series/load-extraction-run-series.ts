import type { ExtractionRunSeriesParamsDto, ProjectParamsDto } from "@bayes-platform/eval-contracts"
import { loaderStaleTime, startQuery } from "@bayes-platform/frontend-lib"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import type { RunSeriesSearch } from "@/lib/run-series-search"
import {
  extractionRunSeriesQueryOptions,
  extractionRunSeriesRecordQueryOptions,
  extractionRunSeriesStabilityQueryOptions,
} from "./api/queries"

/**
 * Loads a series' page: the series, and the first page of its stability, whose figures every page
 * shows. The page of its records the URL names, and the record whose sheet it opens, start loading
 * too, without holding the page back. A series of another dataset, or of another agent, is not
 * found: the page shows one agent's series.
 */
export async function loadExtractionRunSeries(
  queryClient: QueryClient,
  series: ExtractionRunSeriesParamsDto,
  { datasetId, agentId }: { datasetId: string; agentId: string },
  { page, record }: RunSeriesSearch = {},
) {
  if (page) startQuery(queryClient, extractionRunSeriesStabilityQueryOptions(series, page))
  if (record) startQuery(queryClient, extractionRunSeriesRecordQueryOptions(series, record))
  const [loaded] = await orNotFound(() =>
    Promise.all([
      queryClient.query({ ...extractionRunSeriesQueryOptions(series), staleTime: loaderStaleTime }),
      queryClient.query({
        ...extractionRunSeriesStabilityQueryOptions(series, 0),
        staleTime: loaderStaleTime,
      }),
    ]),
  )
  return loaded.evaluationExtractionDatasetId === datasetId && loaded.agentId === agentId
}

/** The params of a series' routes, from a project's. */
export const extractionRunSeriesParamsOf = (
  project: ProjectParamsDto,
  seriesId: string,
): ExtractionRunSeriesParamsDto => ({
  organizationId: project.organizationId,
  projectId: project.projectId,
  evaluationExtractionRunSeriesId: seriesId,
})
