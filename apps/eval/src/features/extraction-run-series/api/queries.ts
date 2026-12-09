import {
  EvalExtractionRunSeriesRoutes,
  type ExtractionRunSeriesOutputDto,
  type ExtractionRunSeriesParamsDto,
  type ProjectParamsDto,
  RUN_SERIES_ROWS_PAGE_SIZE,
} from "@bayes-platform/eval-contracts"
import { pollWhile } from "@bayes-platform/frontend-lib"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { hasSeriesProgressed } from "@/lib/run-series-progress"
import { ACTIVE_RUN_REFETCH_INTERVAL_IN_MILLISECONDS } from "@/lib/run-status"
import { extractionRunSeriesKeys } from "./keys"

/**
 * The extraction run series of a project, the newest first. While one of them is running, the list
 * is read again every few seconds, so its status follows.
 */
export const projectExtractionRunSeriesQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: extractionRunSeriesKeys.ofProject(project),
    queryFn: async ({ signal }) => {
      const series = await apiRequest(EvalExtractionRunSeriesRoutes.getAll, {
        params: project,
        signal,
      })
      return series.sort((first, second) => second.createdAt - first.createdAt)
    },
    refetchInterval: pollWhile(
      (series: ExtractionRunSeriesOutputDto[] | undefined) =>
        series?.some((entry) => entry.status === "running") ?? false,
      ACTIVE_RUN_REFETCH_INTERVAL_IN_MILLISECONDS,
    ),
  })

/**
 * A series, read again every few seconds while it is running. When one of its runs completes, and
 * once it ends, its stability and its records are read again: they do not poll on their own.
 */
export const extractionRunSeriesQueryOptions = (series: ExtractionRunSeriesParamsDto) => {
  // The plain read: its key carries the series' type, for the read of the cache below.
  const plain = queryOptions({
    queryKey: extractionRunSeriesKeys.detail(series),
    queryFn: ({ signal }) =>
      apiRequest(EvalExtractionRunSeriesRoutes.getOne, { params: series, signal }),
  })
  return queryOptions({
    queryKey: plain.queryKey,
    queryFn: async ({ signal, client }) => {
      const read = await apiRequest(EvalExtractionRunSeriesRoutes.getOne, {
        params: series,
        signal,
      })
      // Its stability changes only when a run completes or the series ends: read it again then.
      if (hasSeriesProgressed(client.getQueryData(plain.queryKey), read)) {
        void client.invalidateQueries({ queryKey: extractionRunSeriesKeys.stabilityPages(series) })
        void client.invalidateQueries({ queryKey: extractionRunSeriesKeys.records(series) })
      }
      return read
    },
    refetchInterval: pollWhile(
      (current: ExtractionRunSeriesOutputDto | undefined) => current?.status === "running",
      ACTIVE_RUN_REFETCH_INTERVAL_IN_MILLISECONDS,
    ),
  })
}

/**
 * A page of the stability of a series, counted from 0. It does not poll: the read of the series
 * reads it again when a run completes.
 */
export const extractionRunSeriesStabilityQueryOptions = (
  series: ExtractionRunSeriesParamsDto,
  page: number,
) =>
  queryOptions({
    queryKey: extractionRunSeriesKeys.stability(series, page),
    queryFn: ({ signal }) =>
      apiRequest(EvalExtractionRunSeriesRoutes.getStability, {
        params: series,
        query: { page, limit: RUN_SERIES_ROWS_PAGE_SIZE },
        signal,
      }),
  })

/** What each run of a series gave for one row of its stability. */
export const extractionRunSeriesRecordQueryOptions = (
  series: ExtractionRunSeriesParamsDto,
  key: string,
) =>
  queryOptions({
    queryKey: extractionRunSeriesKeys.record(series, key),
    queryFn: ({ signal }) =>
      apiRequest(EvalExtractionRunSeriesRoutes.getRecord, {
        params: series,
        query: { key },
        signal,
      }),
  })
