import {
  EvalExtractionRunSeriesRoutes,
  type ExtractionRunSeriesOutputDto,
  type ExtractionRunSeriesParamsDto,
  type ExtractionRunSeriesStabilityOutputDto,
  type ProjectParamsDto,
  RUN_SERIES_ROWS_PAGE_SIZE,
} from "@bayes-platform/eval-contracts"
import { pollWhile } from "@bayes-platform/frontend-lib"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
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
 * A series, read again every few seconds while it is running. Once it ends, its stability and its
 * records are read one last time: their last read may come before the last run ended.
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
      const before = client.getQueryData(plain.queryKey)
      if (before?.status === "running" && read.status !== "running") {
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
 * A page of the stability of a series, counted from 0. `isRunning` reads it again every few
 * seconds, as the series' status is not in its answer: the page knows it from the series.
 */
export const extractionRunSeriesStabilityQueryOptions = (
  series: ExtractionRunSeriesParamsDto,
  page: number,
  { isRunning }: { isRunning: boolean } = { isRunning: false },
) =>
  queryOptions({
    queryKey: extractionRunSeriesKeys.stability(series, page),
    queryFn: ({ signal }) =>
      apiRequest(EvalExtractionRunSeriesRoutes.getStability, {
        params: series,
        query: { page, limit: RUN_SERIES_ROWS_PAGE_SIZE },
        signal,
      }),
    refetchInterval: pollWhile<ExtractionRunSeriesStabilityOutputDto>(
      () => isRunning,
      ACTIVE_RUN_REFETCH_INTERVAL_IN_MILLISECONDS,
    ),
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
