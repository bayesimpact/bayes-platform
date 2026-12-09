import type { ConversationRunSeriesParamsDto } from "@bayes-platform/eval-contracts"
import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import {
  conversationRunSeriesQueryOptions,
  conversationRunSeriesStabilityQueryOptions,
} from "./api/queries"

/** Loads a series' page: the series, and the page of its stability the URL names. */
export async function loadConversationRunSeries(
  queryClient: QueryClient,
  series: ConversationRunSeriesParamsDto,
  page = 0,
) {
  await orNotFound(() =>
    Promise.all([
      queryClient.query({
        ...conversationRunSeriesQueryOptions(series),
        staleTime: loaderStaleTime,
      }),
      queryClient.query({
        ...conversationRunSeriesStabilityQueryOptions(series, page),
        staleTime: loaderStaleTime,
      }),
    ]),
  )
}
