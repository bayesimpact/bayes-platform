import {
  EvalConversationSchedulesRoutes,
  EvalExtractionSchedulesRoutes,
  type EvaluationScheduleInputDto,
  type ScheduleOutputDto,
} from "@bayes-platform/eval-contracts"
import type { EvalWorld } from "../factories/eval-world.factory"
import { mockRoute } from "./mock-route"

export function addSchedule(
  world: EvalWorld,
  projectId: string,
  input: EvaluationScheduleInputDto,
): ScheduleOutputDto {
  const { agentId, weekday, time, timeZone, repetitions } = input
  const summary = {
    id: crypto.randomUUID(),
    agentId,
    datasetId:
      input.kind === "conversation" ? input.datasetId : input.evaluationExtractionDatasetId,
    weekday,
    time,
    timeZone,
    repetitions,
    description: input.kind === "conversation" ? (input.description ?? null) : null,
    subsetId: input.kind === "conversation" ? (input.subsetId ?? null) : null,
    recordLimit: input.recordLimit,
    judgeModel: input.kind === "conversation" ? input.judgeModel : null,
    judgeInstructions: input.kind === "conversation" ? input.judgeInstructions : null,
    keyMapping: input.kind === "extraction" ? input.keyMapping : [],
    nextRunAt: Date.now() + 86400000,
    lastRunAt: null,
    status: "waiting" as const,
    lastRevision: null,
  }
  world.schedules.push({ projectId, input, summary })
  return summary
}

export function scheduleHandlers(world: EvalWorld) {
  const list = (projectId: string, kind: EvaluationScheduleInputDto["kind"]) =>
    world.schedules
      .filter((entry) => entry.projectId === projectId && entry.input.kind === kind)
      .map((entry) => entry.summary)
  const remove = (id: string) => {
    world.schedules = world.schedules.filter((entry) => entry.summary.id !== id)
    return { success: true as const }
  }
  return [
    mockRoute(EvalConversationSchedulesRoutes.getAll, ({ params }) =>
      list(params.projectId, "conversation"),
    ),
    mockRoute(EvalExtractionSchedulesRoutes.getAll, ({ params }) =>
      list(params.projectId, "extraction"),
    ),
    mockRoute(EvalConversationSchedulesRoutes.createOne, ({ params, payload }) =>
      addSchedule(world, params.projectId, payload),
    ),
    mockRoute(EvalExtractionSchedulesRoutes.createOne, ({ params, payload }) =>
      addSchedule(world, params.projectId, payload),
    ),
    mockRoute(EvalConversationSchedulesRoutes.deleteOne, ({ params }) => remove(params.scheduleId)),
    mockRoute(EvalExtractionSchedulesRoutes.deleteOne, ({ params }) => remove(params.scheduleId)),
  ]
}
