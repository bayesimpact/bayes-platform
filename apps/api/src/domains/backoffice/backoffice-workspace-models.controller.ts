import {
  BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION,
  BACKOFFICE_ZONE_CONFLICT_CODE,
  BackofficeRoutes,
  type BackofficeZoneConflictDto,
  createBackofficeCustomModelSchema,
  resetBackofficeProjectModelSchema,
  SpeechModelCatalog,
  setBackofficeProjectModelSchema,
  supportsVertexLocations,
  updateBackofficeCustomModelSchema,
  type VertexLocation,
} from "@bayes-platform/api-contracts"
import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common"
import { ZodValidationPipe } from "@/common/zod-validation-pipe"
import { TrackActivity } from "@/domains/activities/track-activity.decorator"
import { JwtAuthGuard } from "@/domains/auth/jwt-auth.guard"
import { CheckPermission } from "@/domains/rbac/check-permission.decorator"
import { CheckPermissionGuard } from "@/domains/rbac/check-permission.guard"
import { UserGuard } from "@/domains/users/user.guard"
import { LLM_PROVIDERS, type LlmProviders } from "@/external/llm/llm.module"
import { defaultVertexLocations } from "@/external/llm/workspace-models/vertex-location"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  type CustomModelView,
  type ProjectModelView,
  WorkspaceModelsService,
} from "@/external/llm/workspace-models/workspace-models.service"
import { SPEECH_SERVERS, type SpeechServers } from "@/external/speech/speech.ports"
import { BackofficeGuard } from "./backoffice.guard"

type ProjectModelsResponse = typeof BackofficeRoutes.listProjectModels.response
type CustomModelsResponse = typeof BackofficeRoutes.listCustomModels.response

/**
 * The two lists of models of a workspace (a project): the models of the code it offers, and the
 * models it adds on servers of its own. Superadmin only, as such a server receives the
 * conversations of the agents that use it. Only these routes ever send a server URL.
 */
@UseGuards(JwtAuthGuard, UserGuard, BackofficeGuard, CheckPermissionGuard)
@Controller()
export class BackofficeWorkspaceModelsController {
  constructor(
    private readonly workspaceModelsService: WorkspaceModelsService,
    @Inject(LLM_PROVIDERS) private readonly llmProviders: LlmProviders,
    @Inject(SPEECH_SERVERS) private readonly speechServers: SpeechServers,
  ) {}

  @Get(BackofficeRoutes.listProjectModels.path)
  @CheckPermission(BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION)
  async listProjectModels(
    @Param("projectId", ParseUUIDPipe) projectId: string,
  ): Promise<ProjectModelsResponse> {
    await this.assertProjectExists(projectId)
    return this.projectModels(projectId)
  }

  @Put(BackofficeRoutes.setProjectModel.path)
  @CheckPermission(BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION)
  @TrackActivity({ action: "backoffice.project_model.update" })
  async setProjectModel(
    @Param("projectId", ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(setBackofficeProjectModelSchema))
    body: typeof BackofficeRoutes.setProjectModel.request,
  ): Promise<ProjectModelsResponse> {
    await this.assertProjectExists(projectId)
    const { confirm, ...change } = body.payload
    if (change.locations !== undefined && !confirm)
      await this.assertNoRevisionLosesZone({
        projectId,
        model: change.model,
        allowed: change.locations,
      })
    await this.workspaceModelsService.setProjectModel({ projectId, ...change })
    return this.projectModels(projectId)
  }

  @Post(BackofficeRoutes.resetProjectModel.path)
  @CheckPermission(BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION)
  @TrackActivity({ action: "backoffice.project_model.reset" })
  async resetProjectModel(
    @Param("projectId", ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(resetBackofficeProjectModelSchema))
    body: typeof BackofficeRoutes.resetProjectModel.request,
  ): Promise<ProjectModelsResponse> {
    await this.assertProjectExists(projectId)
    const { model, confirm } = body.payload
    if (!confirm) {
      // A reset brings back the default zones, which can take away the zone of a version.
      const defaultLocations = await this.defaultLocationsOf({ projectId, model })
      if (defaultLocations)
        await this.assertNoRevisionLosesZone({ projectId, model, allowed: defaultLocations })
    }
    await this.workspaceModelsService.resetProjectModel({ projectId, model })
    return this.projectModels(projectId)
  }

  @Get(BackofficeRoutes.listCustomModels.path)
  @CheckPermission(BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION)
  async listCustomModels(
    @Param("projectId", ParseUUIDPipe) projectId: string,
  ): Promise<CustomModelsResponse> {
    await this.assertProjectExists(projectId)
    return this.customModels(projectId)
  }

  @Post(BackofficeRoutes.createCustomModel.path)
  @CheckPermission(BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION)
  @TrackActivity({ action: "backoffice.custom_model.create" })
  async createCustomModel(
    @Param("projectId", ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(createBackofficeCustomModelSchema))
    body: typeof BackofficeRoutes.createCustomModel.request,
  ): Promise<CustomModelsResponse> {
    await this.assertProjectExists(projectId)
    const { baseModel, ...input } = body.payload
    await this.workspaceModelsService.createCustomModel({ projectId, baseModel, input })
    return this.customModels(projectId)
  }

  @Patch(BackofficeRoutes.updateCustomModel.path)
  @CheckPermission(BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION)
  @TrackActivity({ action: "backoffice.custom_model.update" })
  async updateCustomModel(
    @Param("projectId", ParseUUIDPipe) projectId: string,
    @Param("customModelId", ParseUUIDPipe) customModelId: string,
    @Body(new ZodValidationPipe(updateBackofficeCustomModelSchema))
    body: typeof BackofficeRoutes.updateCustomModel.request,
  ): Promise<CustomModelsResponse> {
    await this.assertProjectExists(projectId)
    await this.workspaceModelsService.updateCustomModel({
      projectId,
      id: customModelId,
      input: body.payload,
    })
    return this.customModels(projectId)
  }

  @Delete(BackofficeRoutes.deleteCustomModel.path)
  @CheckPermission(BACKOFFICE_PROJECT_MODEL_UPDATE_PERMISSION)
  @TrackActivity({ action: "backoffice.custom_model.delete" })
  async deleteCustomModel(
    @Param("projectId", ParseUUIDPipe) projectId: string,
    @Param("customModelId", ParseUUIDPipe) customModelId: string,
  ): Promise<CustomModelsResponse> {
    await this.assertProjectExists(projectId)
    await this.workspaceModelsService.deleteCustomModel({ projectId, id: customModelId })
    return this.customModels(projectId)
  }

  private async projectModels(projectId: string): Promise<ProjectModelsResponse> {
    const [models, speechModels] = await Promise.all([
      this.workspaceModelsService.listProjectModels(projectId),
      this.workspaceModelsService.listProjectSpeechModels(projectId),
    ])
    return {
      data: {
        speechModels: speechModels.map((view) => ({
          ...view,
          displayName: SpeechModelCatalog[view.model].displayName,
          vendor: SpeechModelCatalog[view.model].vendor,
          hasPlatformServer: this.speechServers.platformServer(view.task) !== null,
        })),
        models: models.map((view) => {
          const modelInfos = this.llmProviders[view.provider].getModelInfos(view.model)
          const servedOutsideEu = modelInfos.servedOutsideEu === true
          return {
            ...toProjectModelDto(view),
            deprecation: modelInfos.deprecation ?? null,
            servedOutsideEu,
            locations: supportsVertexLocations(view.model)
              ? (view.storedLocations ?? defaultVertexLocations({ servedOutsideEu }))
              : null,
          }
        }),
      },
    }
  }

  /**
   * Refuses a change of zones that leaves agent versions with no zone to run in, with the list of
   * those versions (409). The back-office shows them and sends the change again with `confirm`.
   */
  private async assertNoRevisionLosesZone(params: {
    projectId: string
    model: string
    allowed: readonly VertexLocation[]
  }): Promise<void> {
    const revisions = await this.workspaceModelsService.findRevisionsLosingZone(params)
    if (revisions.length === 0) return
    const conflict: BackofficeZoneConflictDto = {
      code: BACKOFFICE_ZONE_CONFLICT_CODE,
      message: `${revisions.length} agent version(s) of ${params.model} would have no zone to run in`,
      revisions,
    }
    throw new ConflictException({ statusCode: 409, error: "Conflict", ...conflict })
  }

  /** The zones a reset brings back, or null for a model that takes no zone. */
  private async defaultLocationsOf(params: {
    projectId: string
    model: string
  }): Promise<VertexLocation[] | null> {
    const models = await this.workspaceModelsService.listProjectModels(params.projectId)
    const view = models.find((candidate) => candidate.model === params.model)
    if (!view || !supportsVertexLocations(view.model)) return null
    const servedOutsideEu =
      this.llmProviders[view.provider].getModelInfos(view.model).servedOutsideEu === true
    return defaultVertexLocations({ servedOutsideEu })
  }

  private async customModels(projectId: string): Promise<CustomModelsResponse> {
    const customModels = await this.workspaceModelsService.listCustomModels(projectId)
    return {
      data: {
        customModels: customModels.map(toCustomModelDto),
        types: this.workspaceModelsService.listCustomModelTypes(),
      },
    }
  }

  private async assertProjectExists(projectId: string): Promise<void> {
    if (!(await this.workspaceModelsService.projectExists(projectId)))
      throw new NotFoundException(`Project ${projectId} not found`)
  }
}

function toProjectModelDto(view: ProjectModelView) {
  return {
    model: view.model,
    provider: view.provider,
    selfHosted: view.selfHosted,
    enabled: view.enabled,
    customized: view.customized,
  }
}

function toCustomModelDto(view: CustomModelView) {
  return {
    id: view.id,
    name: view.name,
    baseModel: view.baseModel,
    provider: view.provider,
    task: view.task,
    baseUrl: view.baseUrl,
    hasApiKey: view.hasApiKey,
    servedModelName: view.servedModelName,
    agentCount: view.agentCount,
    createdAt: view.createdAt.getTime(),
  }
}
