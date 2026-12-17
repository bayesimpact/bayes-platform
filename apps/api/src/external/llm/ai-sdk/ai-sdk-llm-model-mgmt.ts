import {
  type AgentModel,
  type AgentModelDeprecation,
  type AgentModelOf,
  AgentModelToAgentProvider,
  type AgentProvider,
} from "@bayes-platform/api-contracts"
import { Logger, NotImplementedException } from "@nestjs/common"
import type { ZodType, z } from "zod"
import type {
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
  LLMModelOptions,
  LLMProvider,
  ModelMetadata,
} from "@/common/interfaces/llm-provider.interface"
import type { SpecificProviderOptions } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import type { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { AISDKLLMToolsMgmt } from "@/external/llm/ai-sdk/ai-sdk-llm-tools-mgmt"
import type { ModelEndpointSettings } from "@/external/llm/workspace-models/model-endpoint.types"

const logger = new Logger("AISDKLLMModelMgmt")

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

/** `override` merged over `base`, object by object; any other value of `override` wins. */
function mergeModelOptions(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value)
  const merged: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(override)) {
    const baseValue = merged[key]
    merged[key] =
      isPlainObject(baseValue) && isPlainObject(value) ? mergeModelOptions(baseValue, value) : value
  }
  return merged
}

/**
 * Everything about the model a provider calls: which model and options it
 * serves, the middleware that captures the raw exchange, and the cleaning of
 * the text the model writes.
 */
export abstract class AISDKLLMModelMgmt<
  Provider extends AgentProvider = AgentProvider,
> extends AISDKLLMToolsMgmt {
  protected checkConfigProviderAndModel(config: LLMConfig): void {
    const provider = AgentModelToAgentProvider[config.model]
    if (provider !== this.getAgentProvider())
      throw new NotImplementedException(
        `DEV - missing or invalid association between agent provider (${provider}) and agent model (${config.model})`,
      )
  }

  /**
   * The model for one call. It is built per call, knowing the call: a model
   * that needs to know which call it serves (the mock's scripted answers, by
   * agent) reads it here rather than from the provider options.
   */
  abstract getLanguageModel(args: {
    config: LLMConfig
    callOrigin: CallOrigin
    callContext: LLMCallContext
    /** The server of the call, when it overrides the environment variables (self-hosted models). */
    endpoint?: ModelEndpointSettings
  })
  /** What the call's model and settings say of it, sent under `model.*`. Providers add their own. */
  getModelMetadata(config: LLMConfig): ModelMetadata {
    return { name: config.model }
  }
  abstract getAgentProvider(): Provider

  protected abstract readonly modelOptions: Record<AgentModelOf<Provider>, ModelOptions>
  /** What the catalog says of each model the provider serves (retirement, data residency). */
  protected abstract readonly modelInfos: Record<AgentModelOf<Provider>, ModelInfos>

  getModelInfos(agentModel: AgentModel): ModelInfos {
    return this.modelInfos[this.toProviderAgentModel(agentModel)]
  }

  getModelOptionsSchema(agentModel: AgentModel): ZodType<SpecificProviderOptions> {
    return this.modelOptions[this.toProviderAgentModel(agentModel)].schema
  }
  getModelOptions(agentModel: AgentModel): SpecificProviderOptions {
    return this.modelOptions[this.toProviderAgentModel(agentModel)].values
  }

  /** See {@link LLMProvider.getInternalCallModelOptions}. A temperature of 0 by default. */
  getInternalCallModelOptions(_agentModel: AgentModel): LLMModelOptions {
    return { temperature: 0 }
  }

  /**
   * The model's default options, with the ones of the call (the agent's
   * stored options, or an internal call's) merged over them and the call
   * settings applied, checked against the model's schema on every call. An
   * option the model does not take (a temperature it deprecated) is dropped.
   * Options that do not fit the schema (stored for another model) fall back
   * to the model's defaults.
   */
  protected buildSpecificProviderOptions({
    config,
  }: {
    config: LLMConfig
  }): SpecificProviderOptions {
    const { schema, values } = this.modelOptions[this.toProviderAgentModel(config.model)]
    const merged = schema.safeParse(
      this.applyConfigToModelOptions({
        config,
        values: mergeModelOptions(values, config.modelOptions ?? {}) as SpecificProviderOptions,
      }),
    )
    if (merged.success) return merged.data
    logger.warn("Model options that do not fit the model, falling back to its defaults", {
      model: config.model,
      modelOptions: config.modelOptions,
      issues: merged.error.issues,
    })
    return schema.parse(this.applyConfigToModelOptions({ config, values }))
  }

  /**
   * Applies the settings of the call that are not model options (the service
   * tier, the thinking level). None by default: a provider that has some
   * overrides this.
   */
  protected applyConfigToModelOptions({
    values,
  }: {
    config: LLMConfig
    values: SpecificProviderOptions
  }): SpecificProviderOptions {
    return values
  }

  /**
   * Narrows a model to the ones this provider serves, so it can index a
   * `Record<AgentModelOf<Provider>, ...>`. A model of another provider, or no
   * model at all (a config carries a plain string), throws.
   */
  protected toProviderAgentModel(agentModel: string): AgentModelOf<Provider> {
    if (AgentModelToAgentProvider[agentModel as AgentModel] !== this.getAgentProvider())
      throw new NotImplementedException(
        `DEV - model ${agentModel} is not served by provider ${this.getAgentProvider()}`,
      )
    return agentModel as AgentModelOf<Provider>
  }

  protected applySpecificToSystemPrompt({
    systemPrompt,
  }: {
    config: LLMConfig
    systemPrompt: string
    callOrigin: CallOrigin
  }): string {
    return systemPrompt
  }

  /**
   * Adapts the message of a structured output call to what the provider
   * accepts, or throws when it cannot take it (a file type it does not read).
   */
  protected applySpecificToStructuredOutputMessage({
    message,
  }: {
    message: LLMChatMessage
    config: LLMConfig
  }): LLMChatMessage {
    return message
  }
}
