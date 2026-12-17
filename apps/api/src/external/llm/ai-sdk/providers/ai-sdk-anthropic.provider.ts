import { createVertexAnthropic } from "@ai-sdk/google-vertex/anthropic"
import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { z } from "zod"
import type {
  LLMConfig,
  ModelMetadata,
  ProviderMetadata,
} from "@/common/interfaces/llm-provider.interface"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import {
  defineModelOptions,
  type ModelCall,
  type ModelProfile,
  type ProfileModel,
} from "@/external/llm/ai-sdk/model-profile"
import { ProviderFetch } from "@/external/llm/ai-sdk/provider-fetch"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"

/** The efforts Claude 5.x accepts: how much the model thinks. */
const effortSchema = z.enum(["low", "medium", "high"])
type ClaudeEffort = z.infer<typeof effortSchema>

/** "medium" keeps a chat turn short. */
const DEFAULT_EFFORT: ClaudeEffort = "medium"

/** An effort and no temperature: Claude 5.x models reject a temperature. All are served on "eu". */
const claudeModel = (): ProfileModel => ({
  options: defineModelOptions(
    z.object({
      providerOptions: z.object({
        anthropic: z.object({ effort: effortSchema }),
      }),
    }),
    { providerOptions: { anthropic: { effort: DEFAULT_EFFORT } } },
  ),
  infos: {},
})

/**
 * Claude models, served by Vertex AI on the EU multi-region endpoint
 * (aiplatform.eu.rep.googleapis.com): the data stays in the EU, and the calls
 * use the same Google credentials and project as Gemini. The model must be
 * enabled in the Model Garden of the project, with a quota for the "eu" region.
 */
export class AnthropicProfile implements ModelProfile<AgentProvider.Anthropic> {
  readonly agentProvider = AgentProvider.Anthropic
  readonly models: Record<AgentModelOf<AgentProvider.Anthropic>, ProfileModel> = {
    [AgentModel.ClaudeSonnet55]: claudeModel(),
    [AgentModel.ClaudeHaiku55]: claudeModel(),
    [AgentModel.ClaudeOpus5]: claudeModel(),
    [AgentModel.ClaudeOpus55]: claudeModel(),
  }

  private readonly fetch = new ProviderFetch()
  private readonly vertexProject = process.env.GOOGLE_VERTEX_PROJECT || "caseai-connect"
  private readonly vertexLocation = "eu"
  // One client per mode, so each keeps its access token cached.
  private readonly client = createVertexAnthropic({
    project: this.vertexProject,
    location: this.vertexLocation,
  })
  private readonly clientWithExtendedTimeouts = createVertexAnthropic({
    project: this.vertexProject,
    location: this.vertexLocation,
    fetch: this.fetch.extendedTimeouts,
  })

  languageModel({ config }: ModelCall): LanguageModelV3 {
    const client = config.useExtendedTimeouts ? this.clientWithExtendedTimeouts : this.client
    return client(config.model)
  }

  providerMetadata(): Omit<ProviderMetadata, "name"> {
    return { project: this.vertexProject }
  }

  modelMetadata({ config }: { config: LLMConfig }): Omit<ModelMetadata, "name"> {
    const stored = (
      config.modelOptions?.providerOptions as { anthropic?: { effort?: unknown } } | undefined
    )?.anthropic?.effort
    // An effort the model does not take is not sent: the call falls back to
    // the default, and the metadata reports the effort actually sent.
    const parsed = effortSchema.safeParse(stored)
    const effort = parsed.success ? parsed.data : DEFAULT_EFFORT
    // The effort is Claude's thinking level: one attribute for both.
    return { location: this.vertexLocation, thinkingLevel: effort.toUpperCase() }
  }
}

@Injectable()
export class AISDKAnthropicProvider extends HarnessLlmProvider<AgentProvider.Anthropic> {
  constructor(@Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter) {
    super(new AnthropicProfile(), llmUsageMeter)
  }
}
