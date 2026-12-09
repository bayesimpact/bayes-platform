import {
  type ConversationRunSeriesInputDto,
  EvalConversationRunSeriesRoutes,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { conversationRunsOfProjectKey } from "@/lib/run-query-keys"
import { conversationRunSeriesKeys } from "./keys"
import { conversationRunSeriesQueryOptions } from "./queries"

/** The project's runs and series load again: a series changes its runs, and they its status. */
const invalidateProjectRuns = (
  queryClient: ReturnType<typeof useQueryClient>,
  project: ProjectParamsDto,
) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: conversationRunSeriesKeys.ofProject(project) }),
    queryClient.invalidateQueries({ queryKey: conversationRunsOfProjectKey(project) }),
  ])

/** Creates a series and starts its runs, in one call of the API. */
export function useStartConversationRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ConversationRunSeriesInputDto) =>
      apiRequest(EvalConversationRunSeriesRoutes.createOne, { params: project, body }),
    // The series the API answers: its page, which opens next, reads it from the cache.
    onSuccess: (series) =>
      queryClient.setQueryData(
        conversationRunSeriesQueryOptions({
          ...project,
          evaluationConversationRunSeriesId: series.id,
        }).queryKey,
        series,
      ),
    onSettled: () => invalidateProjectRuns(queryClient, project),
  })
}

/** Stops the runs of a series that have not ended. */
export function useCancelConversationRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationConversationRunSeriesId: string) =>
      apiRequest(EvalConversationRunSeriesRoutes.cancelOne, {
        params: { ...project, evaluationConversationRunSeriesId },
      }),
    // The series as the API answers it shows at once; its stability and the lists load again.
    onSuccess: (series, evaluationConversationRunSeriesId) =>
      queryClient.setQueryData(
        conversationRunSeriesQueryOptions({ ...project, evaluationConversationRunSeriesId })
          .queryKey,
        series,
      ),
    onSettled: (_series, _error, evaluationConversationRunSeriesId) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: conversationRunSeriesKeys.ofSeries({
            ...project,
            evaluationConversationRunSeriesId,
          }),
        }),
        invalidateProjectRuns(queryClient, project),
      ]),
  })
}

/** Deletes a series with its runs: its own queries go, so a step back does not show it. */
export function useDeleteConversationRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationConversationRunSeriesId: string) =>
      apiRequest(EvalConversationRunSeriesRoutes.deleteOne, {
        params: { ...project, evaluationConversationRunSeriesId },
      }),
    onSuccess: (_answer, evaluationConversationRunSeriesId) =>
      queryClient.removeQueries({
        queryKey: conversationRunSeriesKeys.ofSeries({
          ...project,
          evaluationConversationRunSeriesId,
        }),
      }),
    onSettled: () => invalidateProjectRuns(queryClient, project),
  })
}
