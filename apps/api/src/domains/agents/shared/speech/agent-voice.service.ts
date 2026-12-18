import {
  isSpeechModel,
  SpeechModel,
  SpeechModelCatalog,
  SpeechTask,
} from "@bayes-platform/api-contracts"
import { Inject, Injectable } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsRepository } from "@/domains/agents/settings/agent-settings.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { WorkspaceModelsService } from "@/external/llm/workspace-models/workspace-models.service"
import {
  type AudioServerConfig,
  SPEECH_SERVERS,
  type SpeechServers,
  type SpeechToText,
  type TextToSpeech,
} from "@/external/speech/speech.ports"

/** The speech model an agent picked for a task, and the model of its workspace it may run on. */
type VoiceChoice = { model: string | null; customModelId: string | null }

/**
 * The settings revision a playground runs: the one the person chose, or, with none, the agent's
 * newest settings, its draft first, as a playground reply does.
 */
export type PlaygroundRevision = { revision: number | undefined }

/**
 * The agent whose voice is asked. Without `playground`, the voice of its version in production,
 * which every live channel uses.
 */
export type VoiceOwner = {
  connectScope: RequiredConnectScope
  agentId: string
  playground?: PlaygroundRevision
}

/**
 * The voice of an agent: the servers of the speech models its version in production picked, or
 * the version a playground runs. A task is off when the version picked no model, when the
 * workspace no longer offers the model, or when no server runs it.
 */
@Injectable()
export class AgentVoiceService {
  constructor(
    private readonly agentSettingsRepository: AgentSettingsRepository,
    private readonly workspaceModelsService: WorkspaceModelsService,
    @Inject(SPEECH_SERVERS) private readonly speechServers: SpeechServers,
  ) {}

  /** Which tasks the agent offers, for the app to show or hide its buttons. */
  async getAvailability(params: VoiceOwner): Promise<{ dictation: boolean; readAloud: boolean }> {
    const [dictation, readAloud] = await this.resolveServers(params)
    return { dictation: dictation !== null, readAloud: readAloud !== null }
  }

  /** The server that transcribes the agent's dictation. Null: the agent takes none. */
  async findSpeechToText(params: VoiceOwner): Promise<SpeechToText | null> {
    const [dictation] = await this.resolveServers(params)
    return dictation ? this.speechServers.speechToText(dictation) : null
  }

  /** The server that reads the agent's replies aloud. Null: the agent reads none. */
  async findTextToSpeech(params: VoiceOwner): Promise<TextToSpeech | null> {
    const [, readAloud] = await this.resolveServers(params)
    return readAloud ? this.speechServers.textToSpeech(readAloud) : null
  }

  private async resolveServers(
    owner: VoiceOwner,
  ): Promise<[AudioServerConfig | null, AudioServerConfig | null]> {
    const { connectScope } = owner
    const settings = await this.findSettings(owner)
    if (!settings) return [null, null]
    const projectId = connectScope.projectId
    return Promise.all([
      this.resolveServer({
        projectId,
        task: SpeechTask.Transcription,
        choice: { model: settings.dictationModel, customModelId: settings.dictationCustomModelId },
      }),
      this.resolveServer({
        projectId,
        task: SpeechTask.Synthesis,
        choice: { model: settings.readAloudModel, customModelId: settings.readAloudCustomModelId },
      }),
    ])
  }

  /**
   * The settings whose voice is asked. A revision the agent does not have, or an archived one,
   * has no voice: the playground runs no reply on it either.
   */
  private async findSettings({
    connectScope,
    agentId,
    playground,
  }: VoiceOwner): Promise<AgentSettings | null> {
    if (!playground) return this.agentSettingsRepository.findProduction(connectScope, agentId)
    if (playground.revision === undefined)
      return this.agentSettingsRepository.findLatest(connectScope, agentId)
    return this.agentSettingsRepository.findRevision(connectScope, agentId, playground.revision)
  }

  private async resolveServer({
    projectId,
    task,
    choice,
  }: {
    projectId: string
    task: SpeechTask
    choice: VoiceChoice
  }): Promise<AudioServerConfig | null> {
    const { model, customModelId } = choice
    if (!model || !isSpeechModel(model) || SpeechModelCatalog[model].task !== task) return null
    const autoLanguage = SpeechModelCatalog[model].takesAutoLanguage ?? false

    if (customModelId) {
      const server = await this.workspaceModelsService.resolveSpeechServer({
        projectId,
        customModelId,
      })
      if (!server || server.baseModel !== model) return null
      return {
        url: server.url,
        apiKey: server.apiKey,
        voice: null,
        model: server.servedModelName ?? model,
        autoLanguage,
      }
    }

    const platformServer = this.speechServers.platformServer(task)
    if (!platformServer) return null
    if (model === SpeechModel._MockSynthesis) return { ...platformServer, model }
    const speechModels = await this.workspaceModelsService.listProjectSpeechModels(projectId)
    const offered = speechModels.some(
      (speechModel) => speechModel.model === model && speechModel.enabled,
    )
    return offered ? { ...platformServer, model, autoLanguage } : null
  }
}
