import { createVertex } from "@ai-sdk/google-vertex"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import type { LanguageModel } from "ai"
import { z } from "zod"
import type { LLMConfig, ProviderMetadata } from "@/common/interfaces/llm-provider.interface"
import type { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import {
  defineModelOptions,
  type ModelInfos,
  type ModelOptions,
} from "@/external/llm/ai-sdk/ai-sdk-llm-model-mgmt"
import { AISDKLLMProviderBase } from "@/external/llm/ai-sdk/ai-sdk-llm-provider-base"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"

type VertexAgentModel = AgentModelOf<AgentProvider.Vertex>

@Injectable()
export class AISDKVertexProvider extends AISDKLLMProviderBase<AgentProvider.Vertex> {
  getAgentProvider(): AgentProvider.Vertex {
    return AgentProvider.Vertex
  }

  protected readonly modelOptions: Record<VertexAgentModel, ModelOptions> = {
    [AgentModel.Gemini25Flash]: defineModelOptions(
      z.object({ temperature: z.number().min(0).max(2) }),
      {
        temperature: 0,
      },
    ),
    [AgentModel.Gemini25Pro]: defineModelOptions(
      z.object({ temperature: z.number().min(0).max(2) }),
      {
        temperature: 0,
      },
    ),
  }
  protected readonly modelInfos: Record<VertexAgentModel, ModelInfos> = {
    [AgentModel.Gemini25Flash]: {
      deprecation: {
        deprecatedOn: "2026-09-30",
        recommendedReplacement: AgentModel.Gemini35FlashLite,
      },
    },
    [AgentModel.Gemini25Pro]: {
      deprecation: {
        deprecatedOn: "2026-09-30",
        recommendedReplacement: AgentModel.Gemini35Flash,
      },
    },
  }
  private readonly vertexProvider: ReturnType<typeof createVertex>
  private readonly vertexProviderWithExtendedTimeouts: ReturnType<typeof createVertex>
  private readonly vertexProject: string
  private readonly vertexLocation: string

  constructor(
    configService: ConfigService,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(configService, llmUsageMeter)
    this.vertexProject = configService.get<string>("GOOGLE_VERTEX_PROJECT") || "caseai-connect"
    this.vertexLocation = configService.get<string>("GOOGLE_VERTEX_LOCATION") || "europe-west1"

    // Default provider: relies on the AI SDK / undici default fetch timeouts.
    this.vertexProvider = createVertex({
      project: this.vertexProject,
      location: this.vertexLocation,
    })

    // Extended-timeout provider: opt-in via `config.useExtendedTimeouts` for
    // long-running calls (e.g. extraction agent runs). One client per mode, so
    // each keeps its access token cached.
    this.vertexProviderWithExtendedTimeouts = createVertex({
      project: this.vertexProject,
      location: this.vertexLocation,
      fetch: this.extendedTimeoutsFetch,
    })
  }

  getLanguageModel({ config }: { config: LLMConfig; callOrigin: CallOrigin }): LanguageModel {
    const provider = config.useExtendedTimeouts
      ? this.vertexProviderWithExtendedTimeouts
      : this.vertexProvider
    return provider(config.model)
  }
  override getProviderMetadata(): ProviderMetadata {
    return {
      ...super.getProviderMetadata(),
      project: this.vertexProject,
      location: this.vertexLocation,
    }
  }
}
