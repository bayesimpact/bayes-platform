import { createOpenResponses } from "@ai-sdk/open-responses"
import { createOpenAI } from "@ai-sdk/openai"
import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, NotImplementedException, Optional } from "@nestjs/common"
import { z } from "zod"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
import { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import {
  defineModelOptions,
  type ModelCall,
  type ModelProfile,
  type ProfileModel,
} from "@/external/llm/ai-sdk/model-profile"
import { CustomMedGemmaLanguageModel } from "@/external/llm/ai-sdk/providers/medgemma/custom-med-gemma-language-model"
import { describeToolsForPrompt } from "@/external/llm/ai-sdk/providers/tool-prompt-description"
import { VllmServers } from "@/external/llm/ai-sdk/providers/vllm-servers"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"
import {
  MODEL_ENDPOINT_RESOLVER,
  type ModelEndpointResolver,
  type ModelEndpointSettings,
} from "@/external/llm/workspace-models/model-endpoint.types"

/**
 * MedGemma, on our vLLM servers. It reads its tools in the system prompt and
 * answers them as JSON, through a model of our own; its other calls go through
 * the OpenAI chat API or the Open Responses API.
 */
export class MedGemmaProfile implements ModelProfile<AgentProvider.MedGemma> {
  readonly agentProvider = AgentProvider.MedGemma
  readonly models: Record<AgentModelOf<AgentProvider.MedGemma>, ProfileModel> = {
    // Replaced by Gemma 4, which serves the same projects on the same platform.
    [AgentModel.MedGemma10_27B]: {
      options: defineModelOptions(z.object({ temperature: z.number().min(0).max(2) }), {
        temperature: 0,
      }),
      infos: {
        deprecation: {
          deprecatedOn: "2026-10-23",
          recommendedReplacement: AgentModel.Gemma4_26B,
        },
      },
    },
  }
  readonly servers: VllmServers

  constructor(modelEndpointResolver?: ModelEndpointResolver) {
    this.servers = new VllmServers("Medgemma Provider", modelEndpointResolver)
  }

  resolveEndpoint(args: { config: LLMConfig; callContext: LLMCallContext }) {
    return this.servers.resolveEndpoint(args)
  }

  /** MedGemma uses a different API depending on the call. */
  languageModel({ config, callOrigin, endpoint }: ModelCall): LanguageModelV3 {
    switch (callOrigin) {
      case CallOrigin.generateText:
        return this.openResponsesModel(config, endpoint)
      case CallOrigin.streamChatResponse:
        return this.openAiModel(config, endpoint)
      case CallOrigin.generateStructuredOutput:
      case CallOrigin.streamChatResponse_withTools:
        return this.customModel(config, endpoint)
      default:
        throw new NotImplementedException(`DEV - Unknown callOrigin: ${callOrigin}`)
    }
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
    if (callOrigin !== CallOrigin.streamChatResponse_withTools || !config.tools) return systemPrompt
    const toolDocs = describeToolsForPrompt(config.tools)
    if (!toolDocs) return systemPrompt
    return `${systemPrompt}

##TOOLS
You have access to the following tools:
${toolDocs.join("\n")}

(CRITICAL) To call a tool, you MUST output valid JSON exactly like this:
        {type:"tool", name: "toolName", arguments: '{"key1": "value1", "key2": "value2", ... , "keyX": "valueX" }'}
(CRITICAL) If no tool call is required, you MUST output your answer following exactly the output JSON format :
        {type:"answer", content: '<your answer here>'}`
  }

  private openResponsesModel(config: LLMConfig, endpoint?: ModelEndpointSettings): LanguageModelV3 {
    const { url, apiKey, modelName } = this.servers.modelSettings(config.model, endpoint)
    return createOpenResponses({
      name: this.servers.providerName,
      url: new URL("v1/responses", url).toString(),
      apiKey,
      fetch: this.servers.fetchFor(config, endpoint),
    })(modelName)
  }

  private openAiModel(config: LLMConfig, endpoint?: ModelEndpointSettings): LanguageModelV3 {
    const { url, apiKey, modelName } = this.servers.modelSettings(config.model, endpoint)
    return createOpenAI({
      name: this.servers.providerName,
      baseURL: new URL("v1", url).toString(),
      apiKey,
      fetch: this.servers.fetchFor(config, endpoint),
    })(modelName)
  }

  private customModel(config: LLMConfig, endpoint?: ModelEndpointSettings): LanguageModelV3 {
    const { url, apiKey, modelName } = this.servers.modelSettings(config.model, endpoint)
    return new CustomMedGemmaLanguageModel({
      config: { ...config, model: modelName },
      baseUrl: url,
      apiKey,
      fetch: this.servers.fetchFor(config, endpoint),
    }) as LanguageModelV3
  }
}

@Injectable()
export class AISDKMedGemmaProvider extends HarnessLlmProvider<AgentProvider.MedGemma> {
  constructor(
    @Optional()
    @Inject(MODEL_ENDPOINT_RESOLVER)
    modelEndpointResolver?: ModelEndpointResolver,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(new MedGemmaProfile(modelEndpointResolver), llmUsageMeter)
  }
}
