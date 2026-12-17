import { createOpenAI } from "@ai-sdk/openai"
import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { z } from "zod"
import type {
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
import { ProviderFetch } from "@/external/llm/ai-sdk/provider-fetch"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"

/** The reasoning efforts GPT-5.4 accepts. */
const reasoningEffortSchema = z.enum(["none", "low", "medium", "high"])
type OpenAIReasoningEffort = z.infer<typeof reasoningEffortSchema>

/** "low" keeps the latency of a chat turn close to the one of a flash model. */
const DEFAULT_REASONING_EFFORT: OpenAIReasoningEffort = "low"

type OpenAIOptions = { reasoningEffort: OpenAIReasoningEffort }

/**
 * A reasoning effort and no temperature: GPT-5.x reasoning models reject one.
 * OpenAI does not process the data in the EU: every model is flagged
 * `servedOutsideEu`, and the model pickers label it.
 */
const openAIModel = (): ProfileModel => ({
  options: defineModelOptions(
    z.object({
      providerOptions: z.object({
        openai: z.object({ reasoningEffort: reasoningEffortSchema }),
      }),
    }),
    { providerOptions: { openai: { reasoningEffort: DEFAULT_REASONING_EFFORT } } },
  ),
  infos: { servedOutsideEu: true },
})

/** OpenAI models, called on the standard OpenAI API (api.openai.com) with OPENAI_API_KEY. */
export class OpenAIProfile implements ModelProfile<AgentProvider.OpenAI> {
  readonly agentProvider = AgentProvider.OpenAI
  readonly models: Record<AgentModelOf<AgentProvider.OpenAI>, ProfileModel> = {
    [AgentModel.Gpt54]: openAIModel(),
    [AgentModel.Gpt54Mini]: openAIModel(),
  }
  /** Nothing: an internal call runs on the model's defaults, as GPT-5.x takes no temperature. */
  readonly internalCallModelOptions = {}

  private readonly fetch = new ProviderFetch()
  // The API key is read on each call, so the API starts without one.
  private readonly client = createOpenAI({ apiKey: process.env.OPENAI_API_KEY })
  private readonly clientWithExtendedTimeouts = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    fetch: this.fetch.extendedTimeouts,
  })

  languageModel({ config }: ModelCall): LanguageModelV3 {
    const client = config.useExtendedTimeouts ? this.clientWithExtendedTimeouts : this.client
    return client.responses(config.model)
  }

  /**
   * The settings of the call that are not the agent's: `store: false` keeps
   * the conversation out of OpenAI's response storage, and the encrypted
   * reasoning is sent back instead, so that a tool loop keeps the model's
   * reasoning. The service tier comes from the call (project flag and agent
   * toggle), never from the stored options.
   */
  completeCallOptions({
    config,
    options,
  }: {
    config: LLMConfig
    options: SpecificProviderOptions
  }): SpecificProviderOptions {
    const { openai } = options.providerOptions as { openai: OpenAIOptions }
    return {
      ...options,
      providerOptions: {
        openai: {
          ...openai,
          store: false,
          include: ["reasoning.encrypted_content"],
          ...(config.serviceTier ? { serviceTier: config.serviceTier } : {}),
        },
      },
    }
  }

  modelMetadata({ config }: { config: LLMConfig }): Omit<ModelMetadata, "name"> {
    const stored = (
      config.modelOptions?.providerOptions as { openai?: { reasoningEffort?: unknown } } | undefined
    )?.openai?.reasoningEffort
    // An effort the model does not take is not sent: the call falls back to
    // the default, and the metadata reports the effort actually sent.
    const parsed = reasoningEffortSchema.safeParse(stored)
    const reasoningEffort = parsed.success ? parsed.data : DEFAULT_REASONING_EFFORT
    // The reasoning effort is OpenAI's thinking level: one attribute for both.
    return {
      thinkingLevel: reasoningEffort.toUpperCase(),
      serviceTier: config.serviceTier?.toUpperCase(),
    }
  }
}

@Injectable()
export class AISDKOpenAIProvider extends HarnessLlmProvider<AgentProvider.OpenAI> {
  constructor(@Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter) {
    super(new OpenAIProfile(), llmUsageMeter)
  }
}
