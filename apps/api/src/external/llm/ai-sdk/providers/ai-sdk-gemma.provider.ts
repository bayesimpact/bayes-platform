import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
import { z } from "zod"
import type { LLMConfig, ModelMetadata } from "@/common/interfaces/llm-provider.interface"
import {
  defineModelOptions,
  type ModelInfos,
  type ModelOptions,
} from "@/external/llm/ai-sdk/ai-sdk-llm-model-mgmt"
import { AISDKVllmProviderBase } from "@/external/llm/ai-sdk/providers/ai-sdk-vllm-provider-base"

type GemmaAgentModel = AgentModelOf<AgentProvider.Gemma>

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
const gemma4Options = (): ModelOptions =>
  defineModelOptions(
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
  )

@Injectable()
export class AISDKGemmaProvider extends AISDKVllmProviderBase<AgentProvider.Gemma> {
  protected readonly providerName = "Gemma Provider"

  protected readonly modelOptions: Record<GemmaAgentModel, ModelOptions> = {
    [AgentModel.Gemma4_26B]: gemma4Options(),
    [AgentModel.Gemma4_31B]: gemma4Options(),
  }
  protected readonly modelInfos: Record<GemmaAgentModel, ModelInfos> = {
    [AgentModel.Gemma4_26B]: {},
    [AgentModel.Gemma4_31B]: {},
  }

  getAgentProvider(): AgentProvider.Gemma {
    return AgentProvider.Gemma
  }

  /** The thinking level the call uses: the agent's, else the default. */
  private thinkingLevelOf(config: LLMConfig): GemmaThinkingLevel {
    const options = this.buildSpecificProviderOptions({ config }) as {
      providerOptions?: { gemma?: { thinkingLevel?: GemmaThinkingLevel } }
    }
    return options.providerOptions?.gemma?.thinkingLevel ?? "none"
  }

  /** With thinking on, vLLM renders the template with `enable_thinking`. */
  protected override extraRequestBody(config: LLMConfig): Record<string, unknown> | undefined {
    if (this.thinkingLevelOf(config) !== "on") return undefined
    return { chat_template_kwargs: { enable_thinking: true } }
  }

  override getModelMetadata(config: LLMConfig): ModelMetadata {
    return {
      ...super.getModelMetadata(config),
      thinkingLevel: this.thinkingLevelOf(config).toUpperCase(),
    }
  }

  /** Gemma does not honour the response format: the object is read from its text. */
  protected override readStructuredOutput(result: {
    text: string
    output: Record<string, unknown>
  }): Record<string, unknown> {
    return this.parseStructuredOutputText(result.text)
  }
}
