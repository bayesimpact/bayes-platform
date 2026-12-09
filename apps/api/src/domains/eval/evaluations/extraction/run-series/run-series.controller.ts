import {
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EvalExtractionRunSeriesRoutes,
} from "@bayes-platform/eval-contracts"
import { Controller, ForbiddenException, Logger, Req } from "@nestjs/common"
import type {
  EndpointRequestWithEvaluationExtractionRunSeries,
  EndpointRequestWithProject,
} from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { RouteInput } from "@/common/schema-route/route-input.decorator"
import { SchemaRoute } from "@/common/schema-route/schema-route.decorator"
import type {
  SchemaRouteInput,
  SchemaRouteResponse,
} from "@/common/schema-route/schema-route.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunSeriesService } from "@/domains/evaluations/extraction/run-series/evaluation-extraction-run-series.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunCsvExportService } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-csv-export.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectsService } from "@/domains/projects/projects.service"
import {
  EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_READ_PERMISSION,
  EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { resolveExtractionRunAgentVersion } from "../runs/run-agent-version"
import {
  toExtractionRunSeriesDto,
  toExtractionRunSeriesRecordDto,
  toExtractionRunSeriesStabilityDto,
} from "./run-series.mappers"

/**
 * The extraction run series of a project: the same run started several times, to measure how
 * stable the agent is. The routes use the permissions of the runs. Only creating a series needs
 * `eval-repeated-runs` on the project: the series made before it was turned off stay readable.
 */
@Controller()
export class EvalExtractionRunSeriesController {
  private readonly logger = new Logger(EvalExtractionRunSeriesController.name)

  constructor(
    private readonly seriesService: EvaluationExtractionRunSeriesService,
    private readonly csvExportService: EvaluationExtractionRunCsvExportService,
    private readonly agentSettingsService: AgentSettingsService,
    private readonly projectsService: ProjectsService,
  ) {}

  @SchemaRoute(EvalExtractionRunSeriesRoutes.getAll, {
    permission: { key: EVALUATION_EXTRACTION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project"],
  })
  async getAll(
    @Req() request: EndpointRequestWithProject,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.getAll>> {
    const seriesList = await this.seriesService.listSeries(getRequiredConnectScope(request))
    return { data: seriesList.map(toExtractionRunSeriesDto) }
  }

  @SchemaRoute(EvalExtractionRunSeriesRoutes.getOne, {
    permission: { key: EVALUATION_EXTRACTION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationExtractionRunSeries"],
  })
  async getOne(
    @Req() request: EndpointRequestWithEvaluationExtractionRunSeries,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.getOne>> {
    return { data: toExtractionRunSeriesDto(request.evaluationExtractionRunSeries) }
  }

  /**
   * The checks of a run's `createOne` apply once, to the series. The flag is checked before
   * anything is written.
   */
  @SchemaRoute(EvalExtractionRunSeriesRoutes.createOne, {
    permission: { key: EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION, on: "project" },
    context: ["organization", "project"],
    activity: { action: "evaluationExtractionRunSeries.create" },
  })
  async createOne(
    @Req() request: EndpointRequestWithProject,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalExtractionRunSeriesRoutes.createOne>,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.createOne>> {
    const connectScope = getRequiredConnectScope(request)
    const agentSettings = await resolveExtractionRunAgentVersion({
      agentSettingsService: this.agentSettingsService,
      connectScope,
      agentId: payload.agentId,
      agentSettingsRevision: payload.agentSettingsRevision,
    })
    const isEnabled = await this.projectsService.hasFeature({
      connectScope,
      feature: EVAL_REPEATED_RUNS_FEATURE_FLAG,
    })
    if (!isEnabled) throw new ForbiddenException("Repeated runs are not enabled on this project")

    const series = await this.seriesService.createSeries({
      connectScope,
      userId: request.user.id,
      fields: {
        evaluationExtractionDatasetId: payload.evaluationExtractionDatasetId,
        agentId: payload.agentId,
        agentSettingsId: agentSettings.id,
        keyMapping: payload.keyMapping,
        description: null,
        repetitions: payload.repetitions,
        recordLimit: payload.recordLimit,
      },
    })
    return { data: toExtractionRunSeriesDto(series) }
  }

  @SchemaRoute(EvalExtractionRunSeriesRoutes.getStability, {
    permission: { key: EVALUATION_EXTRACTION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationExtractionRunSeries"],
  })
  async getStability(
    @Req() request: EndpointRequestWithEvaluationExtractionRunSeries,
    @RouteInput() { query }: SchemaRouteInput<typeof EvalExtractionRunSeriesRoutes.getStability>,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.getStability>> {
    const stability = await this.seriesService.getStability({
      connectScope: getRequiredConnectScope(request),
      series: request.evaluationExtractionRunSeries,
      page: query.page,
      limit: query.limit,
    })
    return { data: toExtractionRunSeriesStabilityDto(stability) }
  }

  @SchemaRoute(EvalExtractionRunSeriesRoutes.getRecord, {
    permission: { key: EVALUATION_EXTRACTION_RUN_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationExtractionRunSeries"],
  })
  async getRecord(
    @Req() request: EndpointRequestWithEvaluationExtractionRunSeries,
    @RouteInput() { query }: SchemaRouteInput<typeof EvalExtractionRunSeriesRoutes.getRecord>,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.getRecord>> {
    const recordAcrossRuns = await this.seriesService.getRecordAcrossRuns({
      connectScope: getRequiredConnectScope(request),
      series: request.evaluationExtractionRunSeries,
      key: query.key,
    })
    return { data: toExtractionRunSeriesRecordDto(query.key, recordAcrossRuns) }
  }

  /**
   * As for one run, each run the series cancels gets the CSV export of its results, at best: a
   * failure is logged and the run stays cancelled.
   */
  @SchemaRoute(EvalExtractionRunSeriesRoutes.cancelOne, {
    permission: { key: EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationExtractionRunSeries"],
    activity: { action: "evaluationExtractionRunSeries.cancel" },
  })
  async cancelOne(
    @Req() request: EndpointRequestWithEvaluationExtractionRunSeries,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.cancelOne>> {
    const connectScope = getRequiredConnectScope(request)
    const { evaluationExtractionRunSeries } = request
    const unfinishedRunIds = new Set(
      evaluationExtractionRunSeries.runs
        .filter((run) => run.status === "pending" || run.status === "running")
        .map((run) => run.id),
    )
    let cancelledSeries: RunSeries | null = null
    try {
      cancelledSeries = await this.seriesService.cancelSeries({
        connectScope,
        series: evaluationExtractionRunSeries,
      })
    } finally {
      // When a run fails to cancel, the runs cancelled before or after it get their export too.
      const seriesNow =
        cancelledSeries ??
        (await this.reloadSeriesAtBest(connectScope, evaluationExtractionRunSeries.id))
      await this.exportCancelledRuns(seriesNow?.runs ?? [], unfinishedRunIds)
    }
    return { data: toExtractionRunSeriesDto(cancelledSeries) }
  }

  @SchemaRoute(EvalExtractionRunSeriesRoutes.deleteOne, {
    permission: { key: EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationExtractionRunSeries"],
    activity: { action: "evaluationExtractionRunSeries.delete" },
  })
  async deleteOne(
    @Req() request: EndpointRequestWithEvaluationExtractionRunSeries,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.deleteOne>> {
    await this.seriesService.deleteSeries({
      connectScope: getRequiredConnectScope(request),
      seriesId: request.evaluationExtractionRunSeries.id,
    })
    return { data: { success: true } }
  }

  /** Any series, whatever its status: a description says why it was made or what it showed. */
  @SchemaRoute(EvalExtractionRunSeriesRoutes.updateOne, {
    permission: { key: EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION, on: "project" },
    context: ["organization", "project", "evaluationExtractionRunSeries"],
    activity: { action: "evaluationExtractionRunSeries.update" },
  })
  async updateOne(
    @Req() request: EndpointRequestWithEvaluationExtractionRunSeries,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalExtractionRunSeriesRoutes.updateOne>,
  ): Promise<SchemaRouteResponse<typeof EvalExtractionRunSeriesRoutes.updateOne>> {
    const series = await this.seriesService.setDescription({
      connectScope: getRequiredConnectScope(request),
      series: request.evaluationExtractionRunSeries,
      description: payload.description,
    })
    return { data: toExtractionRunSeriesDto(series) }
  }

  /** Builds the CSV export of each run the cancel ended. A failure is logged. */
  private async exportCancelledRuns(
    runs: RunSeries["runs"],
    unfinishedRunIds: Set<string>,
  ): Promise<void> {
    const cancelledRuns = runs.filter(
      (run) => unfinishedRunIds.has(run.id) && run.status === "cancelled",
    )
    for (const run of cancelledRuns) {
      try {
        await this.csvExportService.generateAndStoreDocument(run)
      } catch (error) {
        this.logger.error(
          `Failed to generate CSV export for cancelled run ${run.id}: ${error instanceof Error ? error.message : String(error)}`,
          error instanceof Error ? error.stack : undefined,
        )
      }
    }
  }

  /** The series as it is now, or null when it cannot be read: the cancel's own error is thrown. */
  private async reloadSeriesAtBest(
    connectScope: RequiredConnectScope,
    seriesId: string,
  ): Promise<RunSeries | null> {
    try {
      return await this.seriesService.getSeries(connectScope, seriesId)
    } catch (error) {
      this.logger.error(
        `Failed to reload series ${seriesId} after its cancel failed: ${error instanceof Error ? error.message : String(error)}`,
      )
      return null
    }
  }
}

type RunSeries = EndpointRequestWithEvaluationExtractionRunSeries["evaluationExtractionRunSeries"]
