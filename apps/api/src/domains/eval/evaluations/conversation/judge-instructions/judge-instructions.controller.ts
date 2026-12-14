import { EvalJudgeInstructionsRoutes } from "@bayes-platform/eval-contracts"
import { Controller, NotFoundException, Req } from "@nestjs/common"
import type { EndpointRequestWithProject } from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { RouteInput } from "@/common/schema-route/route-input.decorator"
import { SchemaRoute } from "@/common/schema-route/schema-route.decorator"
import type {
  SchemaRouteInput,
  SchemaRouteResponse,
} from "@/common/schema-route/schema-route.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationJudgeInstructionsService } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instructions.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunsService } from "@/domains/evaluations/conversation/runs/evaluation-conversation-runs.service"
import {
  EVALUATION_JUDGE_INSTRUCTION_CREATE_PERMISSION,
  EVALUATION_JUDGE_INSTRUCTION_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { toJudgeInstructionDto } from "./judge-instruction.mappers"

/** The instructions for the judge that a project's evaluators saved, and the save of a run's. */
@Controller()
export class EvalJudgeInstructionsController {
  constructor(
    private readonly judgeInstructionsService: EvaluationJudgeInstructionsService,
    private readonly runsService: EvaluationConversationRunsService,
  ) {}

  @SchemaRoute(EvalJudgeInstructionsRoutes.getAll, {
    permission: { key: EVALUATION_JUDGE_INSTRUCTION_READ_PERMISSION, on: "project" },
    context: ["organization", "project"],
  })
  async getAll(
    @Req() request: EndpointRequestWithProject,
  ): Promise<SchemaRouteResponse<typeof EvalJudgeInstructionsRoutes.getAll>> {
    const instructions = await this.judgeInstructionsService.listInstructions(
      getRequiredConnectScope(request),
    )
    return { data: instructions.map(toJudgeInstructionDto) }
  }

  /** A run of another project is not found, as a run that does not exist. */
  @SchemaRoute(EvalJudgeInstructionsRoutes.createOne, {
    permission: { key: EVALUATION_JUDGE_INSTRUCTION_CREATE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationJudgeInstruction.create" },
  })
  async createOne(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalJudgeInstructionsRoutes.createOne>,
  ): Promise<SchemaRouteResponse<typeof EvalJudgeInstructionsRoutes.createOne>> {
    const connectScope = getRequiredConnectScope(request)
    const run = await this.runsService.getRun({
      connectScope,
      runId: payload.evaluationConversationRunId,
    })
    if (!run) throw new NotFoundException("Evaluation conversation run not found")
    const instruction = await this.judgeInstructionsService.saveRunInstructions({
      connectScope,
      run,
      userId: request.user.id,
    })
    return { data: toJudgeInstructionDto(instruction) }
  }
}
