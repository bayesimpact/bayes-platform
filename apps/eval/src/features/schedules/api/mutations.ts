import {
  EvalConversationSchedulesRoutes,
  EvalExtractionSchedulesRoutes,
  type EvaluationScheduleInputDto,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { scheduleKeys } from "./keys"

export function useCreateSchedule(params: ProjectParamsDto) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: EvaluationScheduleInputDto) =>
      body.kind === "conversation"
        ? apiRequest(EvalConversationSchedulesRoutes.createOne, { params, body })
        : apiRequest(EvalExtractionSchedulesRoutes.createOne, { params, body }),
    onSettled: (_data, _error, body) =>
      client.invalidateQueries({ queryKey: scheduleKeys.ofProject(params, body.kind) }),
  })
}

export function useDeleteSchedule(
  project: ProjectParamsDto,
  kind: EvaluationScheduleInputDto["kind"],
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (scheduleId: string) =>
      apiRequest(
        kind === "conversation"
          ? EvalConversationSchedulesRoutes.deleteOne
          : EvalExtractionSchedulesRoutes.deleteOne,
        { params: { ...project, scheduleId } },
      ),
    onSettled: () => client.invalidateQueries({ queryKey: scheduleKeys.ofProject(project, kind) }),
  })
}
