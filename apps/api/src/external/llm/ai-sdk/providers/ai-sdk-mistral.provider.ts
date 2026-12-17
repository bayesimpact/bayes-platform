import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import type { FilePart } from "ai"
import { z } from "zod"
import type {
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
} from "@/common/interfaces/llm-provider.interface"
import { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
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

const mistralOptions = (temperature: number) =>
  defineModelOptions(z.object({ temperature: z.number().min(0).max(2) }), { temperature })

/** Mistral Small, on our vLLM servers. */
export class MistralProfile implements ModelProfile<AgentProvider.Mistral> {
  readonly agentProvider = AgentProvider.Mistral
  readonly models: Record<AgentModelOf<AgentProvider.Mistral>, ProfileModel> = {
    // Its vLLM service was replaced by the 3.2 one: an agent still on it must move.
    [AgentModel.MistralSmall31_24B]: {
      options: mistralOptions(0),
      infos: {
        deprecation: {
          deprecatedOn: "2026-10-20",
          recommendedReplacement: AgentModel.MistralSmall32_24B,
        },
      },
    },
    // Mistral's recommended temperature (generation_config.json).
    [AgentModel.MistralSmall32_24B]: { options: mistralOptions(0.15), infos: {} },
  }
  readonly servers: VllmServers

  constructor(modelEndpointResolver?: ModelEndpointResolver) {
    this.servers = new VllmServers("Mistral Provider", modelEndpointResolver)
  }

  resolveEndpoint(args: { config: LLMConfig; callContext: LLMCallContext }) {
    return this.servers.resolveEndpoint(args)
  }

  languageModel({ config, endpoint }: ModelCall): LanguageModelV3 {
    return this.servers.chatModel(config, endpoint)
  }

  adaptSystemPrompt({
    config,
    systemPrompt,
    callOrigin,
  }: {
    config: LLMConfig
    systemPrompt: string
    callOrigin: CallOrigin
  }): string {
    if (
      callOrigin === CallOrigin.streamChatResponse_withTools &&
      config.tools &&
      Object.keys(config.tools).length > 0
    ) {
      return `${systemPrompt}

(CRITICAL) If a parameters allows null, set the value to null when unknown. Set to null not to quoted "null"`
    }
    return systemPrompt
  }

  /** Mistral does not read PDF files. */
  adaptStructuredOutputMessage({ message }: { message: LLMChatMessage }): LLMChatMessage {
    if (Array.isArray(message.content)) {
      const filePart = message.content.find((part): part is FilePart => part.type === "file")
      if (filePart?.mediaType === "application/pdf") {
        throw new Error(`Model cannot process ${filePart.mediaType} file`)
      }
    }
    return message
  }
}

@Injectable()
export class AISDKMistralProvider extends HarnessLlmProvider<AgentProvider.Mistral> {
  constructor(
    @Optional()
    @Inject(MODEL_ENDPOINT_RESOLVER)
    modelEndpointResolver?: ModelEndpointResolver,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(new MistralProfile(modelEndpointResolver), llmUsageMeter)
  }
}
