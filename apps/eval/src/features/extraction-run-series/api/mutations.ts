import {
  EvalExtractionRunSeriesRoutes,
  type ExtractionRunSeriesInputDto,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { extractionRunsOfProjectKey } from "@/lib/run-query-keys"
import { extractionRunSeriesKeys } from "./keys"
import { extractionRunSeriesQueryOptions } from "./queries"

/** The project's runs and series load again: a series changes its runs, and they its status. */
const invalidateProjectRuns = (
  queryClient: ReturnType<typeof useQueryClient>,
  project: ProjectParamsDto,
) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: extractionRunSeriesKeys.ofProject(project) }),
    queryClient.invalidateQueries({ queryKey: extractionRunsOfProjectKey(project) }),
  ])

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
    // The series as the API answers it shows at once; its stability and the lists load again.
    onSuccess: (series, evaluationExtractionRunSeriesId) =>
      queryClient.setQueryData(
        extractionRunSeriesQueryOptions({ ...project, evaluationExtractionRunSeriesId }).queryKey,
        series,
      ),
    onSettled: (_series, _error, evaluationExtractionRunSeriesId) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: extractionRunSeriesKeys.ofSeries({
            ...project,
            evaluationExtractionRunSeriesId,
          }),
        }),
        invalidateProjectRuns(queryClient, project),
      ]),
  })
}

/** Deletes a series with its runs: its own queries go, so a step back does not show it. */
export function useDeleteExtractionRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationExtractionRunSeriesId: string) =>
      apiRequest(EvalExtractionRunSeriesRoutes.deleteOne, {
        params: { ...project, evaluationExtractionRunSeriesId },
      }),
    onSuccess: (_answer, evaluationExtractionRunSeriesId) =>
      queryClient.removeQueries({
        queryKey: extractionRunSeriesKeys.ofSeries({ ...project, evaluationExtractionRunSeriesId }),
      }),
    onSettled: () => invalidateProjectRuns(queryClient, project),
  })
}
