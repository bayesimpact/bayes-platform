import type { LanguageModelV3 } from "@ai-sdk/provider"
import type {
  AgentModelDeprecation,
  AgentModelOf,
  AgentProvider,
} from "@bayes-platform/api-contracts"
import type { ZodType, z } from "zod"
import type {
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
  LLMModelOptions,
  ModelMetadata,
  ProviderMetadata,
  SpecificProviderOptions,
} from "@/common/interfaces/llm-provider.interface"
import type { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import type { ModelEndpointSettings } from "@/external/llm/workspace-models/model-endpoint.types"

export type { SpecificProviderOptions } from "@/common/interfaces/llm-provider.interface"

/** What the catalog says of a model. */
export type ModelInfos = {
  /** Set when the provider retires the model, with the model to move to. */
  deprecation?: AgentModelDeprecation
  /**
   * `true` when the provider does not serve the model from the EU region: it can only run
   * through a global endpoint, which carries no EU data-processing guarantee. Absent means
   * EU-served. Drives both the endpoint routing and the UI label.
   */
  servedOutsideEu?: boolean
}

/**
 * What a model accepts on top of the standard call settings: the schema of its
 * {@link SpecificProviderOptions} and their default values, which the agent
 * config then overrides (temperature, service tier, thinking level).
 */
export type ModelOptions = {
  schema: ZodType<SpecificProviderOptions>
  values: SpecificProviderOptions
}

/** Pairs a model's options schema with its values, which must conform to it at compile time. */
export function defineModelOptions<Schema extends ZodType<SpecificProviderOptions>>(
  schema: Schema,
  values: z.infer<Schema>,
): ModelOptions {
  return { schema, values }
}

/** A model a profile serves: its options and what the catalog says of it. */
export type ProfileModel = { options: ModelOptions; infos: ModelInfos }

/** One call to a model, as a profile sees it when it builds the model. */
export type ModelCall = {
  config: LLMConfig
  callOrigin: CallOrigin
  callContext: LLMCallContext
  /** The model's options for this call, defaults and call settings applied. */
  options: SpecificProviderOptions
  /** The server of the call, when it overrides the environment variables (self-hosted models). */
  endpoint?: ModelEndpointSettings
}

/**
 * Everything that differs from one provider to the next: the models it
 * serves, how to reach them, and what it adjusts in a call. The rest of a
 * call (the agent loop, the retries, the traces, the metering) is the same
 * for all, in `HarnessLlmProvider`.
 */
export interface ModelProfile<Provider extends AgentProvider = AgentProvider> {
  readonly agentProvider: Provider
  readonly models: Record<AgentModelOf<Provider>, ProfileModel>

  /** The AI SDK model of one call. */
  languageModel(call: ModelCall): LanguageModelV3

  /** Asks the provider to constrain tool arguments to their schema (Vertex Gemini). */
  readonly strictTools?: boolean

  /** The options of an internal call that wants a steady answer. A temperature of 0 by default. */
  readonly internalCallModelOptions?: LLMModelOptions

  /**
   * The config of the call once the profile settled what depends on the
   * workspace (the zone of a Gemini model). Resolved first, so the telemetry
   * and the model read the same config.
   */
  resolveConfig?(args: { config: LLMConfig; callContext: LLMCallContext }): Promise<LLMConfig>

  /** The server the call goes to, when it is not the one of the environment (self-hosted models). */
  resolveEndpoint?(args: {
    config: LLMConfig
    callContext: LLMCallContext
  }): Promise<ModelEndpointSettings | undefined>

  /**
   * Applies the settings of the call that are not model options (the service
   * tier) before the options are checked against the model's schema.
   */
  applyCallSettings?(args: {
    config: LLMConfig
    values: SpecificProviderOptions
  }): SpecificProviderOptions

  /** Adds what the call sends on top of the checked options (OpenAI's `store: false`). */
  completeCallOptions?(args: {
    config: LLMConfig
    options: SpecificProviderOptions
  }): SpecificProviderOptions

  /** Adjusts the system prompt of a call (Mistral's null rule, MedGemma's tool list). */
  adaptSystemPrompt?(args: {
    config: LLMConfig
    systemPrompt: string
    callOrigin: CallOrigin
  }): string

  /**
   * Adapts the message of a structured output call to what the model accepts,
   * or throws when it cannot take it (a file type it does not read).
   */
  adaptStructuredOutputMessage?(args: {
    message: LLMChatMessage
    config: LLMConfig
  }): LLMChatMessage

  /** What the profile says of itself, sent under `provider.*` next to its name. */
  providerMetadata?(): Omit<ProviderMetadata, "name">

  /** What the call's model and settings say of it, sent under `model.*` next to its name. */
  modelMetadata?(args: {
    config: LLMConfig
    options: SpecificProviderOptions
  }): Omit<ModelMetadata, "name">
}
