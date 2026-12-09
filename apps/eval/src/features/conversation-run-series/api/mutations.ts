import {
  type ConversationRunSeriesInputDto,
  type ConversationRunSeriesParamsDto,
  EvalConversationRunSeriesRoutes,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import {
  conversationRunQueryKeyOf,
  conversationRunsOfProjectKey,
  judgeInstructionsQueryKeyOf,
} from "@/lib/run-query-keys"
import { conversationRunSeriesKeys } from "./keys"
import {
  conversationRunSeriesQueryOptions,
  projectConversationRunSeriesQueryOptions,
} from "./queries"

/** The project's runs and series load again: a series changes its runs, and they its status. */
const invalidateProjectRuns = (
  queryClient: ReturnType<typeof useQueryClient>,
  project: ProjectParamsDto,
) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: conversationRunSeriesKeys.ofProject(project) }),
    queryClient.invalidateQueries({ queryKey: conversationRunsOfProjectKey(project) }),
  ])

/** The runs of a series the cache knows: from its page, else from the project's list. */
function cachedRunsOf(queryClient: QueryClient, series: ConversationRunSeriesParamsDto) {
  const read =
    queryClient.getQueryData(conversationRunSeriesQueryOptions(series).queryKey) ??
    queryClient
      .getQueryData(projectConversationRunSeriesQueryOptions(series).queryKey)
      ?.find((entry) => entry.id === series.evaluationConversationRunSeriesId)
  return read?.runs ?? []
}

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
    // Changed saved instructions are saved as new ones when the series is created, as for a run:
    // only a series that started from saved instructions may add some.
    onSettled: (_series, _error, values) =>
      Promise.all([
        invalidateProjectRuns(queryClient, project),
        values.judgeInstructionId == null
          ? undefined
          : queryClient.invalidateQueries({ queryKey: judgeInstructionsQueryKeyOf(project) }),
      ]),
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
    // The series as the API answers it shows at once; its stability, its runs and the lists load
    // again.
    onSuccess: (series, evaluationConversationRunSeriesId) =>
      queryClient.setQueryData(
        conversationRunSeriesQueryOptions({ ...project, evaluationConversationRunSeriesId })
          .queryKey,
        series,
      ),
    onSettled: (series, _error, evaluationConversationRunSeriesId) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: conversationRunSeriesKeys.ofSeries({
            ...project,
            evaluationConversationRunSeriesId,
          }),
        }),
        invalidateProjectRuns(queryClient, project),
        ...(series?.runs ?? []).map((run) =>
          queryClient.invalidateQueries({ queryKey: conversationRunQueryKeyOf(run.id) }),
        ),
      ]),
  })
}

/**
 * Deletes a series with its runs: its own queries and those of its runs go, so a step back does not
 * show them.
 */
export function useDeleteConversationRunSeries(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationConversationRunSeriesId: string) =>
      apiRequest(EvalConversationRunSeriesRoutes.deleteOne, {
        params: { ...project, evaluationConversationRunSeriesId },
      }),
    onSuccess: (_answer, evaluationConversationRunSeriesId) => {
      const series = { ...project, evaluationConversationRunSeriesId }
      for (const run of cachedRunsOf(queryClient, series)) {
        queryClient.removeQueries({ queryKey: conversationRunQueryKeyOf(run.id) })
      }
      queryClient.removeQueries({ queryKey: conversationRunSeriesKeys.ofSeries(series) })
    },
    onSettled: () => invalidateProjectRuns(queryClient, project),
  })
}
