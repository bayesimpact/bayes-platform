import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { z } from "zod"
import type {
  LLMCallContext,
  LLMConfig,
  ModelMetadata,
  SpecificProviderOptions,
} from "@/common/interfaces/llm-provider.interface"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import {
  defineModelOptions,
  type ModelCall,
  type ModelProfile,
  type ProfileModel,
} from "@/external/llm/ai-sdk/model-profile"
import { VllmServers } from "@/external/llm/ai-sdk/providers/vllm-servers"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"
import {
  MODEL_ENDPOINT_RESOLVER,
  type ModelEndpointResolver,
} from "@/external/llm/workspace-models/model-endpoint.types"

/**
 * Gemma 4 thinks or does not: its chat template takes `enable_thinking`, with
 * no level between. "none" leaves it off, as Google's template does by default.
 */
const GEMMA_THINKING_LEVELS = ["none", "on"] as const
type GemmaThinkingLevel = (typeof GEMMA_THINKING_LEVELS)[number]

/**
 * Google's recommended sampling (generation_config.json): temperature 1,
 * top_p 0.95, top_k 64. Thinking stays off unless the agent turns it on.
 */
const gemma4Model = (): ProfileModel => ({
  options: defineModelOptions(
    z.object({
      temperature: z.number().min(0).max(2),
      providerOptions: z.object({
        gemma: z.object({ thinkingLevel: z.enum(GEMMA_THINKING_LEVELS) }),
      }),
    }),
    {
      temperature: 1,
      providerOptions: { gemma: { thinkingLevel: "none" } },
    },
  ),
  infos: {},
})

/** The thinking level of the call: the agent's, else the default. */
function thinkingLevelOf(options: SpecificProviderOptions): GemmaThinkingLevel {
  const { providerOptions } = options as {
    providerOptions?: { gemma?: { thinkingLevel?: GemmaThinkingLevel } }
  }
  return providerOptions?.gemma?.thinkingLevel ?? "none"
}

/** Gemma 4, on our vLLM servers. */
export class GemmaProfile implements ModelProfile<AgentProvider.Gemma> {
  readonly agentProvider = AgentProvider.Gemma
  readonly models: Record<AgentModelOf<AgentProvider.Gemma>, ProfileModel> = {
    [AgentModel.Gemma4_26B]: gemma4Model(),
    [AgentModel.Gemma4_31B]: gemma4Model(),
  }
  readonly servers: VllmServers

  constructor(modelEndpointResolver?: ModelEndpointResolver) {
    this.servers = new VllmServers("Gemma Provider", modelEndpointResolver)
  }

  resolveEndpoint(args: { config: LLMConfig; callContext: LLMCallContext }) {
    return this.servers.resolveEndpoint(args)
  }

  /** With thinking on, vLLM renders the template with `enable_thinking`. */
  languageModel({ config, endpoint, options }: ModelCall): LanguageModelV3 {
    const extraBody =
      thinkingLevelOf(options) === "on"
        ? { chat_template_kwargs: { enable_thinking: true } }
        : undefined
    return this.servers.chatModel(config, endpoint, extraBody)
  }

  modelMetadata({ options }: { options: SpecificProviderOptions }): Omit<ModelMetadata, "name"> {
    return { thinkingLevel: thinkingLevelOf(options).toUpperCase() }
  }
}

@Injectable()
export class AISDKGemmaProvider extends HarnessLlmProvider<AgentProvider.Gemma> {
  constructor(
    @Optional()
    @Inject(MODEL_ENDPOINT_RESOLVER)
    modelEndpointResolver?: ModelEndpointResolver,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(new GemmaProfile(modelEndpointResolver), llmUsageMeter)
  }
}
