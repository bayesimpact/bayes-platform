import {
  AgentModel,
  type AgentModelDeprecation,
  AgentModelToAgentProvider,
  type AgentProvider,
  type AgentSpeechModelDto,
  isSpeechModel,
  SpeechModel,
  SpeechModelCatalog,
  type SpeechTask,
  supportsVertexLocations,
  type VertexLocation,
} from "@bayes-platform/api-contracts"
import { BadRequestException, Inject, Injectable } from "@nestjs/common"
import { z } from "zod"
import { LLM_PROVIDERS, type LlmProviders } from "@/external/llm/llm.module"
import { defaultVertexLocations } from "@/external/llm/workspace-models/vertex-location"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  type AgentCustomModelView,
  type AgentSpeechCustomModelView,
  isSelfHostedModel,
  WorkspaceModelsService,
} from "@/external/llm/workspace-models/workspace-models.service"
import { SPEECH_SERVERS, type SpeechServers } from "@/external/speech/speech.ports"

export const AGENT_DEFAULT_MODELS = {
  agent: AgentModel.Gemini35FlashLite,
  judge: AgentModel.Gemini35FlashLite,
} as const satisfies AvailableModels["defaults"]

export type AgentModelData = {
  agentModel: AgentModel
  agentProvider: AgentProvider
  isAvailable: boolean
  selfHosted: boolean
  agentModelDeprecation: AgentModelDeprecation | null
  servedOutsideEu: boolean
  /** The zones the workspace allows, in protection order. Null: the model takes no zone. */
  locations: VertexLocation[] | null
  optionsSchema: Record<string, unknown>
  defaultOptions: Record<string, unknown>
}

export type AvailableModels = {
  models: AgentModelData[]
  defaults: { agent: AgentModel; judge: AgentModel }
  /** The models the workspace added on servers of its own. Never their server or key. */
  customModels: AgentCustomModelView[]
  /** Who runs the self-hosted models, for their badge. Null when not configured. */
  selfHostedBy: string | null
  /** Every speech model of the code, available when the workspace offers it and a server runs it. */
  speechModels: AgentSpeechModelDto[]
  /** The speech models the workspace added on servers of its own. */
  speechCustomModels: AgentSpeechCustomModelView[]
}

@Injectable()
export class AgentModelsService {
  constructor(
    @Inject(LLM_PROVIDERS) private readonly llmProviders: LlmProviders,
    private readonly workspaceModelsService: WorkspaceModelsService,
    @Inject(SPEECH_SERVERS) private readonly speechServers: SpeechServers,
  ) {}

  /**
   * Every model of the code, marked available when the workspace offers it and it is not retired,
   * and the models the workspace added.
   */
  async getAvailableModels(projectId: string): Promise<AvailableModels> {
    const [projectModels, customModels, projectSpeechModels, speechCustomModels] =
      await Promise.all([
        this.workspaceModelsService.listProjectModels(projectId),
        this.workspaceModelsService.listCustomModelsForAgents(projectId),
        this.workspaceModelsService.listProjectSpeechModels(projectId),
        this.workspaceModelsService.listSpeechCustomModelsForAgents(projectId),
      ])
    const projectModelsByModel = new Map(
      projectModels.map((projectModel) => [projectModel.model, projectModel]),
    )
    const availableModels = Object.values(AgentModel)
      .filter((agentModel) => agentModel !== AgentModel._Mock)
      .map((agentModel) => {
        const agentProvider = AgentModelToAgentProvider[agentModel]
        const llmProvider = this.llmProviders[agentProvider]
        const modelInfos = llmProvider.getModelInfos(agentModel)
        const projectModel = projectModelsByModel.get(agentModel)
        return {
          agentModel,
          agentProvider,
          isAvailable:
            projectModel?.enabled === true && !this.isModelRetired(modelInfos.deprecation),
          selfHosted: isSelfHostedModel(agentModel),
          agentModelDeprecation: modelInfos.deprecation ?? null,
          servedOutsideEu: modelInfos.servedOutsideEu === true,
          locations: this.allowedLocations({
            model: agentModel,
            storedLocations: projectModel?.storedLocations ?? null,
          }),
          optionsSchema: z.toJSONSchema(llmProvider.getModelOptionsSchema(agentModel)) as Record<
            string,
            unknown
          >,
          defaultOptions: llmProvider.getModelOptions(agentModel),
        }
      })
    return {
      models: availableModels,
      defaults: AGENT_DEFAULT_MODELS,
      customModels,
      selfHostedBy: this.workspaceModelsService.getSelfHostedOperator(),
      speechModels: projectSpeechModels.map((speechModel) => ({
        model: speechModel.model,
        task: speechModel.task,
        displayName: SpeechModelCatalog[speechModel.model].displayName,
        vendor: SpeechModelCatalog[speechModel.model].vendor,
        isAvailable:
          speechModel.enabled && this.speechServers.platformServer(speechModel.task) !== null,
      })),
      speechCustomModels,
    }
  }

  /**
   * Checks the speech model an agent picks for a task: a speech model of that task the workspace
   * offers and the platform runs, or a model the workspace added (`customModelId`) that runs it.
   */
  async assertSpeechModelAvailable({
    projectId,
    task,
    model,
    customModelId,
  }: {
    projectId: string
    task: SpeechTask
    model: string
    customModelId: string | null
  }): Promise<void> {
    if (!isSpeechModel(model) || SpeechModelCatalog[model].task !== task)
      throw new BadRequestException(`Model ${model} does not do ${task}`)
    if (customModelId) {
      await this.workspaceModelsService.assertCustomModelUsable({ projectId, customModelId, model })
      return
    }
    const speechModels = await this.workspaceModelsService.listProjectSpeechModels(projectId)
    const offered =
      model === SpeechModel._MockSynthesis ||
      speechModels.some((speechModel) => speechModel.model === model && speechModel.enabled)
    if (!offered || this.speechServers.platformServer(task) === null)
      throw new BadRequestException(`Model ${model} is not available in this workspace`)
  }

  /**
   * Checks the model an agent picks: a model of the code the workspace offers, or a model the
   * workspace added (`customModelId`), which runs `model`.
   */
  async assertAvailable({
    projectId,
    model,
    customModelId,
  }: {
    projectId: string
    model: string
    customModelId?: string | null
  }): Promise<void> {
    if ((model as AgentModel) === AgentModel._Mock && !customModelId) return
    const provider = AgentModelToAgentProvider[model as AgentModel]
    if (!provider) throw new BadRequestException(`Unknown model: ${model}`)
    if (customModelId) {
      await this.workspaceModelsService.assertCustomModelUsable({
        projectId,
        customModelId,
        model,
      })
    } else {
      const enabledModels = await this.workspaceModelsService.listEnabledModels(projectId)
      if (!enabledModels.has(model as AgentModel))
        throw new BadRequestException(`Model ${model} is not available in this workspace`)
    }
    const llmProvider = this.llmProviders[provider]
    if (this.isModelRetired(llmProvider.getModelInfos(model as AgentModel).deprecation))
      throw new BadRequestException(`Model ${model} is no longer available`)
  }

  /**
   * The zones a workspace allows for a model: the ones it chose, else the default of the code.
   * Null for a model that takes no zone.
   */
  allowedLocations({
    model,
    storedLocations,
  }: {
    model: AgentModel
    storedLocations: VertexLocation[] | null
  }): VertexLocation[] | null {
    if (!supportsVertexLocations(model)) return null
    const servedOutsideEu =
      this.llmProviders[AgentModelToAgentProvider[model]].getModelInfos(model).servedOutsideEu ===
      true
    return storedLocations ?? defaultVertexLocations({ servedOutsideEu })
  }

  /** Checks the zone an agent picks in its model options: the workspace must allow it. */
  async assertLocationAllowed({
    projectId,
    model,
    providerOptions,
  }: {
    projectId: string
    model: AgentModel
    providerOptions: Record<string, unknown> | null | undefined
  }): Promise<void> {
    const location = (
      providerOptions?.providerOptions as { vertex?: { location?: VertexLocation } } | undefined
    )?.vertex?.location
    if (location === undefined) return
    const allowed = this.allowedLocations({
      model,
      storedLocations: await this.workspaceModelsService.getVertexLocations({ projectId, model }),
    })
    if (!allowed?.includes(location))
      throw new BadRequestException(
        `Zone ${location} is not allowed for ${model} in this workspace`,
      )
  }

  resolveModelOptions({
    model,
    providerOptions,
  }: {
    model: AgentModel
    providerOptions: Record<string, unknown> | null | undefined
  }): Record<string, unknown> {
    const llmProvider = this.llmProviders[AgentModelToAgentProvider[model]]
    if (providerOptions == null) return llmProvider.getModelOptions(model)
    const parsed = llmProvider.getModelOptionsSchema(model).safeParse(providerOptions)
    if (!parsed.success)
      throw new BadRequestException(
        `Invalid options for model ${model}: ${parsed.error.issues
          .map((issue) => `${issue.path.join(".")} ${issue.message}`)
          .join("; ")}`,
      )
    return parsed.data
  }

  isModelRetired(deprecation: AgentModelDeprecation | undefined, now: Date = new Date()): boolean {
    if (!deprecation) return false
    return now.toISOString().slice(0, 10) > deprecation.deprecatedOn
  }
}
