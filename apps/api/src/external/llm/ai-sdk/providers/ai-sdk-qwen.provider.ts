import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { z } from "zod"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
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

/** Qwen, on our vLLM servers. */
export class QwenProfile implements ModelProfile<AgentProvider.Qwen> {
  readonly agentProvider = AgentProvider.Qwen
  readonly models: Record<AgentModelOf<AgentProvider.Qwen>, ProfileModel> = {
    // Qwen's recommended non-thinking sampling (model card): temperature 0.7, top_p 0.8, top_k 20, presence_penalty 1.5.
    [AgentModel.Qwen38_27B]: {
      options: defineModelOptions(z.object({ temperature: z.number().min(0).max(2) }), {
        temperature: 0.7,
      }),
      infos: {},
    },
  }
  readonly servers: VllmServers

  constructor(modelEndpointResolver?: ModelEndpointResolver) {
    this.servers = new VllmServers("Qwen Provider", modelEndpointResolver)
  }

  resolveEndpoint(args: { config: LLMConfig; callContext: LLMCallContext }) {
    return this.servers.resolveEndpoint(args)
  }

  languageModel({ config, endpoint }: ModelCall): LanguageModelV3 {
    return this.servers.chatModel(config, endpoint)
  }
}

@Injectable()
export class AISDKQwenProvider extends HarnessLlmProvider<AgentProvider.Qwen> {
  constructor(
    @Optional()
    @Inject(MODEL_ENDPOINT_RESOLVER)
    modelEndpointResolver?: ModelEndpointResolver,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(new QwenProfile(modelEndpointResolver), llmUsageMeter)
  }
}
