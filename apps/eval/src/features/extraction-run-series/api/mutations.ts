import {
  EvalExtractionRunSeriesRoutes,
  type ExtractionRunSeriesInputDto,
  type ExtractionRunSeriesParamsDto,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { extractionRunQueryKeyOf, extractionRunsOfProjectKey } from "@/lib/run-query-keys"
import { extractionRunSeriesKeys } from "./keys"
import { extractionRunSeriesQueryOptions, projectExtractionRunSeriesQueryOptions } from "./queries"

/** The project's runs and series load again: a series changes its runs, and they its status. */
const invalidateProjectRuns = (
  queryClient: ReturnType<typeof useQueryClient>,
  project: ProjectParamsDto,
) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: extractionRunSeriesKeys.ofProject(project) }),
    queryClient.invalidateQueries({ queryKey: extractionRunsOfProjectKey(project) }),
  ])

/** The runs of a series the cache knows: from its page, else from the project's list. */
function cachedRunsOf(queryClient: QueryClient, series: ExtractionRunSeriesParamsDto) {
  const read =
    queryClient.getQueryData(extractionRunSeriesQueryOptions(series).queryKey) ??
    queryClient
      .getQueryData(projectExtractionRunSeriesQueryOptions(series).queryKey)
      ?.find((entry) => entry.id === series.evaluationExtractionRunSeriesId)
  return read?.runs ?? []
}

/** Creates a series and starts its runs, in one call of the API. */
export function useStartExtractionRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ExtractionRunSeriesInputDto) =>
      apiRequest(EvalExtractionRunSeriesRoutes.createOne, { params: project, body }),
    // The series the API answers: its page, which opens next, reads it from the cache.
    onSuccess: (series) =>
      queryClient.setQueryData(
        extractionRunSeriesQueryOptions({ ...project, evaluationExtractionRunSeriesId: series.id })
          .queryKey,
        series,
      ),
    onSettled: () => invalidateProjectRuns(queryClient, project),
  })
}

/** Stops the runs of a series that have not ended. */
export function useCancelExtractionRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationExtractionRunSeriesId: string) =>
      apiRequest(EvalExtractionRunSeriesRoutes.cancelOne, {
        params: { ...project, evaluationExtractionRunSeriesId },
      }),
    // The series as the API answers it shows at once; its stability, its runs and the lists load
    // again.
    onSuccess: (series, evaluationExtractionRunSeriesId) =>
      queryClient.setQueryData(
        extractionRunSeriesQueryOptions({ ...project, evaluationExtractionRunSeriesId }).queryKey,
        series,
      ),
    onSettled: (series, _error, evaluationExtractionRunSeriesId) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: extractionRunSeriesKeys.ofSeries({
            ...project,
            evaluationExtractionRunSeriesId,
          }),
        }),
        invalidateProjectRuns(queryClient, project),
        ...(series?.runs ?? []).map((run) =>
          queryClient.invalidateQueries({ queryKey: extractionRunQueryKeyOf(run.id) }),
        ),
      ]),
  })
}

/**
 * Deletes a series with its runs: its own queries and those of its runs go, so a step back does not
 * show them.
 */
export function useDeleteExtractionRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationExtractionRunSeriesId: string) =>
      apiRequest(EvalExtractionRunSeriesRoutes.deleteOne, {
        params: { ...project, evaluationExtractionRunSeriesId },
      }),
    onSuccess: (_answer, evaluationExtractionRunSeriesId) => {
      const series = { ...project, evaluationExtractionRunSeriesId }
      for (const run of cachedRunsOf(queryClient, series)) {
        queryClient.removeQueries({ queryKey: extractionRunQueryKeyOf(run.id) })
      }
      queryClient.removeQueries({ queryKey: extractionRunSeriesKeys.ofSeries(series) })
    },
    onSettled: () => invalidateProjectRuns(queryClient, project),
  })
}
