import type { ExtractionRunSeriesParamsDto } from "@bayes-platform/eval-contracts"
import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import {
  extractionRunSeriesQueryOptions,
  extractionRunSeriesStabilityQueryOptions,
} from "./api/queries"

/** Loads a series' page: the series, and the page of its stability the URL names. */
export async function loadExtractionRunSeries(
  queryClient: QueryClient,
  series: ExtractionRunSeriesParamsDto,
  page = 0,
) {
  await orNotFound(() =>
    Promise.all([
      queryClient.query({ ...extractionRunSeriesQueryOptions(series), staleTime: loaderStaleTime }),
      queryClient.query({
        ...extractionRunSeriesStabilityQueryOptions(series, page),
        staleTime: loaderStaleTime,
      }),
    ]),
  )
}
