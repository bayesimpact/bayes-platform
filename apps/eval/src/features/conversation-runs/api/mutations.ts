import {
  type ConversationRunInputDto,
  type ConversationRunParamsDto,
  type ConversationRunUpdateInputDto,
  EvalConversationRunsRoutes,
  EvalJudgeInstructionsRoutes,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { CONVERSATION_RUN_SERIES_QUERY_KEY } from "@/lib/run-query-keys"
import { conversationRunKeys } from "./keys"
import { conversationRunQueryOptions } from "./queries"

/** What starts a run: what creates it, and how many records it asks, `null` for all of them. */
export type StartConversationRunInput = ConversationRunInputDto & { recordLimit: number | null }

/**
 * Creates a run, then starts it: the API does each in its own call. A run that could not start
 * is deleted, so it does not wait for ever among the runs, and another try makes no second one.
 */
export function useStartConversationRun(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ recordLimit, ...body }: StartConversationRunInput) => {
      const run = await apiRequest(EvalConversationRunsRoutes.createOne, { params: project, body })
      const params = { ...project, evaluationConversationRunId: run.id }
      try {
        return await apiRequest(EvalConversationRunsRoutes.executeOne, {
          params,
          body: { recordLimit },
        })
      } catch (error) {
        // The start's error is the one the person sees; a run the deletion leaves shows as waiting.
        await apiRequest(EvalConversationRunsRoutes.deleteOne, { params }).catch(() => undefined)
        throw error
      }
    },
    // The run the API answers: its page, which opens next, reads it from the cache.
    onSuccess: (run) =>
      queryClient.setQueryData(
        conversationRunQueryOptions({ ...project, evaluationConversationRunId: run.id }).queryKey,
        run,
      ),
    // Changed saved instructions are saved as new ones when the run is created: only a run that
    // started from saved instructions may add some.
    onSettled: (_run, _error, values) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationRunKeys.ofProject(project) }),
        values.judgeInstructionId === null
          ? undefined
          : queryClient.invalidateQueries({
              queryKey: conversationRunKeys.judgeInstructions(project),
            }),
      ]),
  })
}

/** Saves the instructions a run gave its judge: the run then points at them. */
export function useSaveJudgeInstruction(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationConversationRunId: string) =>
      apiRequest(EvalJudgeInstructionsRoutes.createOne, {
        params: project,
        body: { evaluationConversationRunId },
      }),
    onSettled: (_instruction, _error, evaluationConversationRunId) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationRunKeys.judgeInstructions(project) }),
        queryClient.invalidateQueries({
          queryKey: conversationRunKeys.detail({ ...project, evaluationConversationRunId }),
        }),
        queryClient.invalidateQueries({ queryKey: conversationRunKeys.ofProject(project) }),
      ]),
  })
}

/** Changes the description of a run: the run shows it at once, and the project's list again. */
export function useUpdateConversationRunDescription(run: ConversationRunParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ConversationRunUpdateInputDto) =>
      apiRequest(EvalConversationRunsRoutes.updateOne, { params: run, body }),
    onSuccess: (updated) =>
      queryClient.setQueryData(conversationRunQueryOptions(run).queryKey, updated),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationRunKeys.detail(run) }),
        queryClient.invalidateQueries({ queryKey: conversationRunKeys.ofProject(run) }),
      ]),
  })
}

/**
 * A run changed: itself, its records and the project's list load again, and its series, whose
 * status and figures follow its runs.
 */
function useRunChange(
  project: ProjectParamsDto,
  route: typeof EvalConversationRunsRoutes.cancelOne | typeof EvalConversationRunsRoutes.retryOne,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationConversationRunId: string) =>
      apiRequest(route, { params: { ...project, evaluationConversationRunId } }),
    // The run as the API answers it shows at once; its records and the list load again after.
    onSuccess: (run, evaluationConversationRunId) =>
      queryClient.setQueryData(
        conversationRunQueryOptions({ ...project, evaluationConversationRunId }).queryKey,
        run,
      ),
    onSettled: (run, _error, evaluationConversationRunId) => {
      const params = { ...project, evaluationConversationRunId }
      // A failed call answers no run: the run the cache holds says whether it belongs to a series.
      const seriesId = (
        run ?? queryClient.getQueryData(conversationRunQueryOptions(params).queryKey)
      )?.seriesId
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationRunKeys.ofRun(params) }),
        queryClient.invalidateQueries({ queryKey: conversationRunKeys.ofProject(project) }),
        seriesId == null
          ? undefined
          : queryClient.invalidateQueries({ queryKey: CONVERSATION_RUN_SERIES_QUERY_KEY }),
      ])
    },
  })
}

/** Stops a run that waits or is under way. */
export const useCancelConversationRun = (project: ProjectParamsDto) =>
  useRunChange(project, EvalConversationRunsRoutes.cancelOne)

/** Asks again the records of a run that failed. */
export const useRetryConversationRun = (project: ProjectParamsDto) =>
  useRunChange(project, EvalConversationRunsRoutes.retryOne)

/** Deletes a run with its records: its own queries go, so a step back does not show it. */
export function useDeleteConversationRun(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (evaluationConversationRunId: string) =>
      apiRequest(EvalConversationRunsRoutes.deleteOne, {
        params: { ...project, evaluationConversationRunId },
      }),
    onSuccess: (_answer, evaluationConversationRunId) =>
      queryClient.removeQueries({
        queryKey: conversationRunKeys.ofRun({ ...project, evaluationConversationRunId }),
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: conversationRunKeys.ofProject(project) }),
  })
}
