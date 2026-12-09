import {
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EvalConversationRunSeriesRoutes,
} from "@bayes-platform/eval-contracts"
import { Controller, ForbiddenException, Req, UnprocessableEntityException } from "@nestjs/common"
import type {
  EndpointRequestWithEvaluationConversationRunSeries,
  EndpointRequestWithProject,
} from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { RouteInput } from "@/common/schema-route/route-input.decorator"
import { SchemaRoute } from "@/common/schema-route/schema-route.decorator"
import type {
  SchemaRouteInput,
  SchemaRouteResponse,
} from "@/common/schema-route/schema-route.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationJudgeInstructionsService } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instructions.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunSeriesService } from "@/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectsService } from "@/domains/projects/projects.service"
import {
  EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_READ_PERMISSION,
  EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { isAgentModel, resolveRunAgentVersion } from "../runs/run-agent-version"
import {
  toConversationRunSeriesDto,
  toConversationRunSeriesRecordDto,
  toConversationRunSeriesStabilityDto,
} from "./run-series.mappers"

/**
 * The conversation run series of a project: the same run started several times, to measure how
 * stable the agent is. The routes use the permissions of the runs. Only creating a series needs
 * `eval-repeated-runs` on the project: the series made before it was turned off stay readable.
 */
@Controller()
export class EvalConversationRunSeriesController {
  constructor(
    private readonly seriesService: EvaluationConversationRunSeriesService,
    private readonly agentSettingsService: AgentSettingsService,
    private readonly judgeInstructionsService: EvaluationJudgeInstructionsService,
    private readonly projectsService: ProjectsService,
  ) {}

  @SchemaRoute(EvalConversationRunSeriesRoutes.getAll, {
    permission: { key: EVALUATION_CONVERSATION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project"],
  })
  async getAll(
    @Req() request: EndpointRequestWithProject,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.getAll>> {
    const seriesList = await this.seriesService.listSeries(getRequiredConnectScope(request))
    return { data: seriesList.map(toConversationRunSeriesDto) }
  }

  @SchemaRoute(EvalConversationRunSeriesRoutes.getOne, {
    permission: { key: EVALUATION_CONVERSATION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationRunSeries"],
  })
  async getOne(
    @Req() request: EndpointRequestWithEvaluationConversationRunSeries,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.getOne>> {
    return { data: toConversationRunSeriesDto(request.evaluationConversationRunSeries) }
  }

  /**
   * The checks of a run's `createOne` apply once, to the series. The flag is checked before
   * anything is written.
   */
  @SchemaRoute(EvalConversationRunSeriesRoutes.createOne, {
    permission: { key: EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationConversationRunSeries.create" },
  })
  async createOne(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationRunSeriesRoutes.createOne>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.createOne>> {
    const connectScope = getRequiredConnectScope(request)
    const { judgeModel } = payload
    // As for a run: a known judge model must be available to the project, an unknown one is
    // refused with a 422 after the version is resolved.
    if (isAgentModel(judgeModel))
      await this.agentSettingsService.assertModelAvailable({ connectScope, model: judgeModel })
    const agentSettings = await resolveRunAgentVersion({
      agentSettingsService: this.agentSettingsService,
      connectScope,
      agentId: payload.agentId,
      agentSettingsRevision: payload.agentSettingsRevision,
    })
    if (!isAgentModel(judgeModel))
      throw new UnprocessableEntityException(`Invalid judge model: ${judgeModel}`)
    // Saved instructions of another project, or that do not exist, are refused before the series.
    const startedFrom =
      payload.judgeInstructionId === null
        ? null
        : await this.judgeInstructionsService.getInstruction(
            connectScope,
            payload.judgeInstructionId,
          )
    const isEnabled = await this.projectsService.hasFeature({
      connectScope,
      feature: EVAL_REPEATED_RUNS_FEATURE_FLAG,
    })
    if (!isEnabled) throw new ForbiddenException("Repeated runs are not enabled on this project")

    const series = await this.seriesService.createSeries({
      connectScope,
      userId: request.user.id,
      fields: {
        evaluationConversationDatasetId: payload.datasetId,
        agentId: payload.agentId,
        agentSettingsId: agentSettings.id,
        judgeModel,
        judgeInstructions: payload.judgeInstructions,
        startedFrom,
        description: payload.description ?? null,
        repetitions: payload.repetitions,
        recordLimit: payload.recordLimit,
      },
    })
    return { data: toConversationRunSeriesDto(series) }
  }

  @SchemaRoute(EvalConversationRunSeriesRoutes.getStability, {
    permission: { key: EVALUATION_CONVERSATION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationRunSeries"],
  })
  async getStability(
    @Req() request: EndpointRequestWithEvaluationConversationRunSeries,
    @RouteInput() { query }: SchemaRouteInput<typeof EvalConversationRunSeriesRoutes.getStability>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.getStability>> {
    const stability = await this.seriesService.getStability({
      connectScope: getRequiredConnectScope(request),
      series: request.evaluationConversationRunSeries,
      page: query.page,
      limit: query.limit,
    })
    return { data: toConversationRunSeriesStabilityDto(stability) }
  }

  @SchemaRoute(EvalConversationRunSeriesRoutes.getRecord, {
    permission: { key: EVALUATION_CONVERSATION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationRunSeries"],
  })
  async getRecord(
    @Req() request: EndpointRequestWithEvaluationConversationRunSeries,
    @RouteInput() { query }: SchemaRouteInput<typeof EvalConversationRunSeriesRoutes.getRecord>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.getRecord>> {
    const recordAcrossRuns = await this.seriesService.getRecordAcrossRuns({
      connectScope: getRequiredConnectScope(request),
      series: request.evaluationConversationRunSeries,
      key: query.key,
    })
    return { data: toConversationRunSeriesRecordDto(query.key, recordAcrossRuns) }
  }

  @SchemaRoute(EvalConversationRunSeriesRoutes.cancelOne, {
    permission: { key: EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationRunSeries"],
    activity: { action: "evaluationConversationRunSeries.cancel" },
  })
  async cancelOne(
    @Req() request: EndpointRequestWithEvaluationConversationRunSeries,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.cancelOne>> {
    const series = await this.seriesService.cancelSeries({
      connectScope: getRequiredConnectScope(request),
      series: request.evaluationConversationRunSeries,
    })
    return { data: toConversationRunSeriesDto(series) }
  }

  @SchemaRoute(EvalConversationRunSeriesRoutes.deleteOne, {
    permission: { key: EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationRunSeries"],
    activity: { action: "evaluationConversationRunSeries.delete" },
  })
  async deleteOne(
    @Req() request: EndpointRequestWithEvaluationConversationRunSeries,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.deleteOne>> {
    await this.seriesService.deleteSeries({
      connectScope: getRequiredConnectScope(request),
      seriesId: request.evaluationConversationRunSeries.id,
    })
    return { data: { success: true } }
  }

  /** Any series, whatever its status: a description says why it was made or what it showed. */
  @SchemaRoute(EvalConversationRunSeriesRoutes.updateOne, {
    permission: { key: EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationConversationRunSeries"],
    activity: { action: "evaluationConversationRunSeries.update" },
  })
  async updateOne(
    @Req() request: EndpointRequestWithEvaluationConversationRunSeries,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationRunSeriesRoutes.updateOne>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationRunSeriesRoutes.updateOne>> {
    const series = await this.seriesService.setDescription({
      connectScope: getRequiredConnectScope(request),
      series: request.evaluationConversationRunSeries,
      description: payload.description,
    })
    return { data: toConversationRunSeriesDto(series) }
  }
}
