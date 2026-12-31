import {
  EvalConversationSchedulesRoutes,
  EvalExtractionSchedulesRoutes,
  type EvaluationScheduleInputDto,
  type ProjectParamsDto,
  type ScheduleOutputDto,
} from "@bayes-platform/eval-contracts"
import { pollWhile } from "@bayes-platform/frontend-lib"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import {
  conversationRunSeriesOfProjectKey,
  conversationRunsOfProjectKey,
  extractionRunSeriesOfProjectKey,
  extractionRunsOfProjectKey,
  judgeInstructionsQueryKeyOf,
} from "@/lib/run-query-keys"
import { scheduleKeys } from "./keys"

export const schedulesQueryOptions = (
  params: ProjectParamsDto,
  kind: EvaluationScheduleInputDto["kind"],
) => {
  const queryKey = scheduleKeys.ofProject(params, kind)
  return queryOptions({
    queryKey,
    queryFn: async ({ signal, client }): Promise<ScheduleOutputDto[]> => {
      const schedules = await apiRequest(
        kind === "conversation"
          ? EvalConversationSchedulesRoutes.getAll
          : EvalExtractionSchedulesRoutes.getAll,
        { params, signal },
      )
      const previous = client.getQueryData(schedulesQueryOptions(params, kind).queryKey)
      if (previous) {
        const lastRuns = new Map(previous.map((entry) => [entry.id, entry.lastRunAt]))
        if (
          schedules.some(
            (entry) => entry.lastRunAt !== null && entry.lastRunAt !== lastRuns.get(entry.id),
          )
        ) {
          const isConversation = kind === "conversation"
          if (isConversation) {
            void client.invalidateQueries({ queryKey: judgeInstructionsQueryKeyOf(params) })
          }
          void client.invalidateQueries({
            queryKey: isConversation
              ? conversationRunsOfProjectKey(params)
              : extractionRunsOfProjectKey(params),
          })
          void client.invalidateQueries({
            queryKey: isConversation
              ? conversationRunSeriesOfProjectKey(params)
              : extractionRunSeriesOfProjectKey(params),
          })
        }
      }
      return schedules
    },
    // An evaluation can start while its dataset page stays open.
    refetchInterval: pollWhile(
      (entries: ScheduleOutputDto[] | undefined) => Boolean(entries?.length),
      60000,
    ),
  })
}
