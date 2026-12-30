import {
  EvalConversationSchedulesRoutes,
  EvalExtractionSchedulesRoutes,
} from "@bayes-platform/eval-contracts"
import { Controller, Req } from "@nestjs/common"
import type { EndpointRequestWithProject } from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { RouteInput } from "@/common/schema-route/route-input.decorator"
import { SchemaRoute } from "@/common/schema-route/schema-route.decorator"
import type {
  SchemaRouteInput,
  SchemaRouteResponse,
} from "@/common/schema-route/schema-route.types"
import {
  EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_READ_PERMISSION,
  EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import type { EvaluationSchedule } from "./evaluation-schedule.entity"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationScheduleService } from "./evaluation-schedule.service"

function summary({
  id,
  agentId,
  configuration: input,
  nextRunAt,
  lastRunAt,
  status,
  lastRevision,
}: EvaluationSchedule) {
  const { weekday, time, timeZone, repetitions } = input
  const datasetId =
    input.kind === "conversation" ? input.datasetId : input.evaluationExtractionDatasetId
  return {
    id,
    agentId,
    datasetId,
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
    status,
    lastRevision,
    nextRunAt: nextRunAt.getTime(),
    lastRunAt: lastRunAt?.getTime() ?? null,
  }
}

@Controller()
export class EvaluationSchedulesController {
  constructor(private readonly service: EvaluationScheduleService) {}

  @SchemaRoute(EvalConversationSchedulesRoutes.getAll, {
    permission: { key: EVALUATION_CONVERSATION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project"],
  })
  async getAllConversation(
    @Req() request: EndpointRequestWithProject,
  ): Promise<SchemaRouteResponse<typeof EvalConversationSchedulesRoutes.getAll>> {
    const scope = getRequiredConnectScope(request)
    return { data: (await this.service.list(scope, "conversation")).map(summary) }
  }

  @SchemaRoute(EvalConversationSchedulesRoutes.createOne, {
    permission: { key: EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationConversationSchedule.create" },
  })
  async createOneConversation(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() input: SchemaRouteInput<typeof EvalConversationSchedulesRoutes.createOne>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationSchedulesRoutes.createOne>> {
    const scope = getRequiredConnectScope(request)
    return { data: summary(await this.service.create(scope, request.user.id, input.payload)) }
  }

  @SchemaRoute(EvalConversationSchedulesRoutes.deleteOne, {
    permission: { key: EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationConversationSchedule.delete" },
  })
  async deleteOneConversation(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() input: SchemaRouteInput<typeof EvalConversationSchedulesRoutes.deleteOne>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationSchedulesRoutes.deleteOne>> {
    const scope = getRequiredConnectScope(request)
    await this.service.remove(scope, input.params.scheduleId, "conversation")
    return { data: { success: true } }
  }

  @SchemaRoute(EvalExtractionSchedulesRoutes.getAll, {
    permission: { key: EVALUATION_EXTRACTION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project"],
  })
  async getAllExtraction(
    @Req() request: EndpointRequestWithProject,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionSchedulesRoutes.getAll>> {
    const scope = getRequiredConnectScope(request)
    return { data: (await this.service.list(scope, "extraction")).map(summary) }
  }

  @SchemaRoute(EvalExtractionSchedulesRoutes.createOne, {
    permission: { key: EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationExtractionSchedule.create" },
  })
  async createOneExtraction(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() input: SchemaRouteInput<typeof EvalExtractionSchedulesRoutes.createOne>,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionSchedulesRoutes.createOne>> {
    const scope = getRequiredConnectScope(request)
    return { data: summary(await this.service.create(scope, request.user.id, input.payload)) }
  }

  @SchemaRoute(EvalExtractionSchedulesRoutes.deleteOne, {
    permission: { key: EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationExtractionSchedule.delete" },
  })
  async deleteOneExtraction(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() input: SchemaRouteInput<typeof EvalExtractionSchedulesRoutes.deleteOne>,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionSchedulesRoutes.deleteOne>> {
    const scope = getRequiredConnectScope(request)
    await this.service.remove(scope, input.params.scheduleId, "extraction")
    return { data: { success: true } }
  }
}
