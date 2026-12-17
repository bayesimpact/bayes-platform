import { createVertex } from "@ai-sdk/google-vertex"
import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { z } from "zod"
import type { ProviderMetadata } from "@/common/interfaces/llm-provider.interface"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import {
  defineModelOptions,
  type ModelCall,
  type ModelProfile,
  type ProfileModel,
} from "@/external/llm/ai-sdk/model-profile"
import { ProviderFetch } from "@/external/llm/ai-sdk/provider-fetch"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"

const gemini25Options = () =>
  defineModelOptions(z.object({ temperature: z.number().min(0).max(2) }), { temperature: 0 })

/** Gemini 2.5 on Vertex AI, in the region of `GOOGLE_VERTEX_LOCATION`. */
export class VertexProfile implements ModelProfile<AgentProvider.Vertex> {
  readonly agentProvider = AgentProvider.Vertex
  readonly models: Record<AgentModelOf<AgentProvider.Vertex>, ProfileModel> = {
    [AgentModel.Gemini25Flash]: {
      options: gemini25Options(),
      infos: {
        deprecation: {
          deprecatedOn: "2026-09-30",
          recommendedReplacement: AgentModel.Gemini35FlashLite,
        },
      },
    },
    [AgentModel.Gemini25Pro]: {
      options: gemini25Options(),
      infos: {
        deprecation: {
          deprecatedOn: "2026-09-30",
          recommendedReplacement: AgentModel.Gemini35Flash,
        },
      },
    },
  }

  private readonly fetch = new ProviderFetch()
  private readonly vertexProject = process.env.GOOGLE_VERTEX_PROJECT || "caseai-connect"
  private readonly vertexLocation = process.env.GOOGLE_VERTEX_LOCATION || "europe-west1"
  // One client per mode, so each keeps its access token cached.
  private readonly client = createVertex({
    project: this.vertexProject,
    location: this.vertexLocation,
  })
  private readonly clientWithExtendedTimeouts = createVertex({
    project: this.vertexProject,
    location: this.vertexLocation,
    fetch: this.fetch.extendedTimeouts,
  })

  languageModel({ config }: ModelCall): LanguageModelV3 {
    const client = config.useExtendedTimeouts ? this.clientWithExtendedTimeouts : this.client
    return client(config.model)
  }

  providerMetadata(): Omit<ProviderMetadata, "name"> {
    return { project: this.vertexProject, location: this.vertexLocation }
  }
}

@Injectable()
export class AISDKVertexProvider extends HarnessLlmProvider<AgentProvider.Vertex> {
  constructor(@Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter) {
    super(new VertexProfile(), llmUsageMeter)
  }
}
