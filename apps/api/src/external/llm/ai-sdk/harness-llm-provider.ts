import type { JSONSchema7 } from "@ai-sdk/provider"
import {
  type AgentModel,
  type AgentModelOf,
  AgentModelToAgentProvider,
  type AgentProvider,
} from "@bayes-platform/api-contracts"
import { Logger, NotImplementedException } from "@nestjs/common"
import { trace } from "@opentelemetry/api"
import type { ZodType } from "zod"
import type {
  AdditionalMetadata,
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
  LLMModelOptions,
  LLMProvider,
  ModelMetadata,
  ProviderMetadata,
  SpecificProviderOptions,
  TelemetryMetadata,
} from "@/common/interfaces/llm-provider.interface"
import { removeNullish } from "@/common/utils/remove-nullish"
import {
  messagesFromModelMessages,
  toolsFromToolSet,
} from "@/external/llm/ai-sdk/ai-sdk-harness-adapter"
import { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import type { ModelInfos, ModelProfile } from "@/external/llm/ai-sdk/model-profile"
import {
  AiSdkModelGateway,
  BackoffRetry,
  type ModelTarget,
  type RetryPolicy,
  SpecificErrorsRetry,
} from "@/external/llm/gateway"
import {
  AgentTurn,
  hasTokenCounts,
  LeakedToolCallRecovery,
  MalformedArgumentsRepair,
  type ModelOutputPart,
  type ModelRequest,
  ObjectSchema,
  RepeatedStepTextFilter,
  stopPolicyFor,
  sumTokenUsage,
  type TokenUsage,
  ToolBox,
} from "@/external/llm/harness"
import { type SpanAttributes, telemetrySpanAttributes } from "@/external/llm/telemetry"
import { HarnessTracer } from "@/external/llm/telemetry/harness-tracer"
import type { LlmUsageCallKind } from "@/external/llm/usage/llm-usage.entity"
import type { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"
import type { ModelEndpointSettings } from "@/external/llm/workspace-models/model-endpoint.types"

const logger = new Logger("HarnessLlmProvider")
/** The logs of the recovery of tool calls a model wrote in its text. */
const leakedToolCallLogger = new Logger("LeakedToolCall")
/** The logs of the repair of tool calls whose arguments a model broke. */
const malformedToolCallLogger = new Logger("MalformedToolCall")

// Upper bound on the tokens one streamed step can generate, reasoning
// included. A model can loop on one token without end (observed with Gemma
// 4 after a tool call): without a bound, the generation runs for minutes.
export const MAX_STREAM_OUTPUT_TOKENS = 16384

/** The retries of a call the provider does not retry itself, as the AI SDK's default. */
const DEFAULT_MAX_RETRIES = 2

function textOfParts(parts: ModelOutputPart[]): string {
  return parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("")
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

/** What the steps of a call to one model share: its config, endpoint, options and AI SDK model. */
type PreparedCall = {
  config: LLMConfig
  callOrigin: CallOrigin
  target: ModelTarget
  telemetryMetadata: TelemetryMetadata
}

/**
 * The LLM provider of every model: a streamed chat turn on our agent loop, a
 * text generation and a structured output, through the model gateway, with
 * the retries, the traces and the metering. What differs from one provider
 * to the next is in its {@link ModelProfile}.
 */
export class HarnessLlmProvider<Provider extends AgentProvider = AgentProvider>
  implements LLMProvider
{
  /**
   * The meter is optional: a provider built without it (a test provider,
   * built with `new`) does not meter.
   */
  constructor(
    readonly profile: ModelProfile<Provider>,
    private readonly llmUsageMeter?: LlmUsageMeter,
  ) {}

  getAgentProvider(): Provider {
    return this.profile.agentProvider
  }

  getModelInfos(agentModel: AgentModel): ModelInfos {
    return this.profileModel(agentModel).infos
  }

  getModelOptionsSchema(agentModel: AgentModel): ZodType<SpecificProviderOptions> {
    return this.profileModel(agentModel).options.schema
  }

  getModelOptions(agentModel: AgentModel): SpecificProviderOptions {
    return this.profileModel(agentModel).options.values
  }

  /** See {@link LLMProvider.getInternalCallModelOptions}. A temperature of 0 by default. */
  getInternalCallModelOptions(_agentModel: AgentModel): LLMModelOptions {
    return this.profile.internalCallModelOptions ?? { temperature: 0 }
  }

  /** What the provider says of itself, sent under `provider.*`. */
  getProviderMetadata(): ProviderMetadata {
    return { name: this.profile.agentProvider, ...this.profile.providerMetadata?.() }
  }

  /** What the call's model and settings say of it, sent under `model.*`. */
  getModelMetadata(config: LLMConfig): ModelMetadata {
    const extra = this.profile.modelMetadata?.({ config, options: this.modelOptionsFor(config) })
    return { name: config.model, ...extra }
  }

  /**
   * The model's default options, with the ones of the call (the agent's
   * stored options, or an internal call's) merged over them and the call
   * settings applied, checked against the model's schema on every call. An
   * option the model does not take (a temperature it deprecated) is dropped.
   * Options that do not fit the schema (stored for another model) fall back
   * to the model's defaults.
   */
  modelOptionsFor(config: LLMConfig): SpecificProviderOptions {
    const { schema, values } = this.profileModel(config.model).options
    const applyCallSettings = (options: SpecificProviderOptions) =>
      this.profile.applyCallSettings?.({ config, values: options }) ?? options
    const merged = schema.safeParse(
      applyCallSettings(
        mergeModelOptions(values, config.modelOptions ?? {}) as SpecificProviderOptions,
      ),
    )
    const options = merged.success ? merged.data : undefined
    if (!merged.success) {
      logger.warn("Model options that do not fit the model, falling back to its defaults", {
        model: config.model,
        modelOptions: config.modelOptions,
        issues: merged.error.issues,
      })
    }
    const checked = options ?? schema.parse(applyCallSettings(values))
    return this.profile.completeCallOptions?.({ config, options: checked }) ?? checked
  }

  async *streamChatResponse({
    messages,
    config: requestedConfig,
    callContext,
    additionalMetadata,
  }: {
    messages: LLMChatMessage[]
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): AsyncGenerator<string, void, unknown> {
    const conversationMessages = this.toConversationMessages(messages, "stream response")
    const prepared = await this.prepareCall({
      config: requestedConfig,
      callOrigin: requestedConfig.tools
        ? CallOrigin.streamChatResponse_withTools
        : CallOrigin.streamChatResponse,
      callContext,
      additionalMetadata,
    })
    const { config, callOrigin, target, telemetryMetadata } = prepared
    const systemMessage = messages.find((message) => message.role === "system")?.content
    const systemPrompt = this.adaptSystemPrompt({
      systemPrompt:
        (typeof systemMessage === "string" ? systemMessage : "") || config.systemPrompt || "",
      config,
      callOrigin,
    })

    // The repair of a call's arguments and the recovery of a leaked call ask
    // the same model for a structured output, without tools.
    const sideGateway = new AiSdkModelGateway({ retryPolicy: new BackoffRetry(target) })
    const meterInternalUsage = (usage: TokenUsage) => {
      if (hasTokenCounts(usage))
        this.meterUsage({ callContext, config, callKind: "internal", usage })
    }
    const turn = new AgentTurn({
      gateway: new AiSdkModelGateway({
        retryPolicy: new BackoffRetry(target),
        strictTools: this.profile.strictTools === true,
      }),
      toolBox: new ToolBox(toolsFromToolSet(config.tools, config)),
      stopPolicy: stopPolicyFor(config),
      tracer: new HarnessTracer({
        functionId: this.streamFunctionId(conversationMessages),
        metadata: removeNullish({
          ...this.buildMetadata({ config, callContext, telemetryMetadata }),
          userMessage: this.userMessageForTelemetry(conversationMessages),
        }),
        model: { provider: target.model.provider, modelId: target.model.modelId },
        settings: {
          maxOutputTokens: MAX_STREAM_OUTPUT_TOKENS,
          temperature: target.temperature,
          maxRetries: DEFAULT_MAX_RETRIES,
        },
        agentModel: config.model,
      }),
      // Arguments the model broke (invalid JSON) are regenerated through
      // structured output instead of being lost.
      repair: new MalformedArgumentsRepair({
        gateway: sideGateway,
        onUsage: meterInternalUsage,
        log: malformedToolCallLogger,
      }),
      leakedToolCallRecovery: new LeakedToolCallRecovery({
        gateway: sideGateway,
        onUsage: meterInternalUsage,
        log: leakedToolCallLogger,
      }),
      maxOutputTokens: MAX_STREAM_OUTPUT_TOKENS,
    })

    // The usage is collected step by step, each step being one call to the
    // model: a turn that fails or that the client cuts is then metered for
    // the steps that ended. The usage of a step cut halfway is not known, the
    // provider never sent it.
    //
    // Some models (Gemma) write their message, call a tool in the same step,
    // then write the very same message again once the tool result comes
    // back. The steps are stored as one reply, so the user would read it
    // twice: the filter drops a step's text when it repeats the previous
    // step's text word for word.
    const stepUsages: TokenUsage[] = []
    const repeatedStepTextFilter = new RepeatedStepTextFilter()
    try {
      for await (const event of turn.run({
        system: systemPrompt || undefined,
        messages: messagesFromModelMessages(conversationMessages),
      })) {
        if (event.type === "step-end" && hasTokenCounts(event.usage)) stepUsages.push(event.usage)
        const text = repeatedStepTextFilter.feed(event)
        if (text.length > 0) yield text
      }
      const remainingText = repeatedStepTextFilter.flush()
      if (remainingText.length > 0) yield remainingText
      const droppedBlocks = repeatedStepTextFilter.dropped()
      if (droppedBlocks.length > 0) {
        logger.warn("Dropped text the model repeated after a tool result", {
          model: config.model,
          blocks: droppedBlocks.length,
          characters: droppedBlocks.reduce((total, block) => total + block.length, 0),
        })
        trace.getActiveSpan()?.setAttribute("llm.repeated_step_text.blocks", droppedBlocks.length)
      }
    } catch (error) {
      logger.error("Stream failed", {
        model: config.model,
        error: error instanceof Error ? error.message : String(error),
      })
      throw error
    } finally {
      // Runs when the turn ends, fails, or stops because the client left.
      // Best-effort: `meterUsage` never throws.
      if (stepUsages.length > 0) {
        this.meterUsage({
          callContext,
          config,
          callKind: "answer",
          usage: sumTokenUsage(stepUsages),
        })
      }
    }
  }

  async generateText({
    prompt,
    config: requestedConfig,
    callContext,
    additionalMetadata,
  }: {
    prompt: string
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): Promise<string> {
    const prepared = await this.prepareCall({
      config: requestedConfig,
      callOrigin: CallOrigin.generateText,
      callContext,
      additionalMetadata,
    })
    const { config } = prepared
    const { gateway, tracer } = await this.singleCall({
      prepared,
      callContext,
      functionId: "LLMProvider.generateText",
    })
    const request: ModelRequest = {
      system: config.systemPrompt,
      messages: [{ role: "user", text: prompt, attachments: [] }],
    }
    const result = await tracer.traceGeneration({
      request,
      run: async () => {
        const generated = await gateway.generate(request)
        return { ...generated, text: textOfParts(generated.parts) }
      },
    })
    this.meterUsage({ callContext, config, callKind: "internal", usage: result.usage })
    return result.text
  }

  async generateStructuredOutput({
    message,
    schema,
    config: requestedConfig,
    callContext,
    additionalMetadata,
  }: {
    message: LLMChatMessage
    schema: Record<string, unknown>
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): Promise<Record<string, unknown>> {
    const prepared = await this.prepareCall({
      config: requestedConfig,
      callOrigin: CallOrigin.generateStructuredOutput,
      callContext,
      additionalMetadata,
    })
    const { config } = prepared
    const adaptedMessage =
      this.profile.adaptStructuredOutputMessage?.({ message, config }) ?? message
    const conversationMessages = this.toConversationMessages(
      [adaptedMessage],
      "generate structured output",
    )
    const { gateway, tracer } = await this.singleCall({
      prepared,
      callContext,
      functionId: "LLMProvider.generateStructuredOutput",
      schema,
    })
    const request = {
      system: config.systemPrompt,
      messages: messagesFromModelMessages(conversationMessages),
      schema: ObjectSchema.json(schema),
    }
    // A generation that fails sends no usage, so nothing is metered. An
    // answer that does not fit the schema was generated, but the gateway
    // throws before giving its usage, as the AI SDK did.
    const result = await tracer.traceGeneration({
      request,
      run: () => gateway.generateObject(request),
    })
    this.meterUsage({ callContext, config, callKind: "internal", usage: result.usage })
    // A JSON Schema checks nothing: the object is the JSON object the model wrote.
    return result.object as Record<string, unknown>
  }

  /**
   * Settles the config of the call (the zone of a Gemini model) and builds
   * its model. Fails before any call when the model is not the profile's.
   */
  private async prepareCall({
    config: requestedConfig,
    callOrigin,
    callContext,
    additionalMetadata,
  }: {
    config: LLMConfig
    callOrigin: CallOrigin
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): Promise<PreparedCall> {
    const config =
      (await this.profile.resolveConfig?.({ config: requestedConfig, callContext })) ??
      requestedConfig
    this.checkModel(config)
    const telemetryMetadata: TelemetryMetadata = {
      ...additionalMetadata,
      provider: this.getProviderMetadata(),
      model: this.getModelMetadata(config),
    }
    const endpoint = await this.profile.resolveEndpoint?.({ config, callContext })
    return {
      config,
      callOrigin,
      target: this.targetFor({ config, callOrigin, callContext, endpoint }),
      telemetryMetadata,
    }
  }

  private targetFor({
    config,
    callOrigin,
    callContext,
    endpoint,
  }: {
    config: LLMConfig
    callOrigin: CallOrigin
    callContext: LLMCallContext
    endpoint?: ModelEndpointSettings
  }): ModelTarget {
    const options = this.modelOptionsFor(config)
    return {
      model: this.profile.languageModel({ config, callOrigin, callContext, options, endpoint }),
      temperature: options.temperature,
      providerOptions: options.providerOptions as ModelTarget["providerOptions"],
    }
  }

  /** The gateway and the tracer of a call outside a turn (a text generation, a structured output). */
  private async singleCall({
    prepared,
    callContext,
    functionId,
    schema,
  }: {
    prepared: PreparedCall
    callContext: LLMCallContext
    functionId: string
    schema?: Record<string, unknown>
  }): Promise<{ gateway: AiSdkModelGateway; tracer: HarnessTracer }> {
    const { config, target, telemetryMetadata } = prepared
    const { retryPolicy, maxRetries } = await this.retryPolicyFor({ prepared, callContext })
    return {
      gateway: new AiSdkModelGateway({ retryPolicy }),
      tracer: new HarnessTracer({
        functionId,
        metadata: this.buildMetadata({
          config,
          callContext,
          schema: schema as JSONSchema7 | undefined,
          telemetryMetadata,
        }),
        model: { provider: target.model.provider, modelId: target.model.modelId },
        settings: { temperature: target.temperature, maxRetries },
        agentModel: config.model,
      }),
    }
  }

  /**
   * The retries of a call outside a turn. A call that asks for retries on
   * specific errors (`nbRetriesOnSpecificErrors`), or a flex call that falls
   * back to the standard tier, only retries the errors worth retrying.
   * Otherwise the gateway retries as the AI SDK did, unless the call forbids it.
   */
  private async retryPolicyFor({
    prepared,
    callContext,
  }: {
    prepared: PreparedCall
    callContext: LLMCallContext
  }): Promise<{ retryPolicy: RetryPolicy; maxRetries: number }> {
    const { config, callOrigin, target } = prepared
    const retries = config.nbRetriesOnSpecificErrors ?? 0
    const fallsBackToStandardTier = config.serviceTier === "flex" && config.fallbackToStandardTier
    if (retries === 0 && !fallsBackToStandardTier) {
      const maxRetries = config.forceNoRetry ? 0 : DEFAULT_MAX_RETRIES
      return { retryPolicy: new BackoffRetry(target, { maxRetries }), maxRetries }
    }
    const fallbackConfig = {
      ...config,
      serviceTier: undefined,
      nbRetriesOnSpecificErrors: 0,
      fallbackToStandardTier: false,
      forceNoRetry: true,
    } as LLMConfig
    const fallback = fallsBackToStandardTier
      ? this.targetFor({
          config: fallbackConfig,
          callOrigin,
          callContext,
          endpoint: await this.profile.resolveEndpoint?.({ config: fallbackConfig, callContext }),
        })
      : undefined
    return {
      retryPolicy: new SpecificErrorsRetry({
        target,
        retries,
        flex: config.serviceTier === "flex" ? { fallback } : undefined,
        label: `${callOrigin}:${config.model} with serviceTier: ${config.serviceTier ?? "<undefined>"}`,
      }),
      maxRetries: 0,
    }
  }

  private adaptSystemPrompt(args: {
    config: LLMConfig
    systemPrompt: string
    callOrigin: CallOrigin
  }): string {
    return this.profile.adaptSystemPrompt?.(args) ?? args.systemPrompt
  }

  /**
   * Best-effort: records the usage of a call in the meter, when one is wired
   * in. A metering failure never breaks the LLM call: it is only logged.
   */
  private meterUsage({
    callContext,
    config,
    callKind,
    usage,
  }: {
    callContext: LLMCallContext
    config: LLMConfig
    callKind: LlmUsageCallKind
    usage: TokenUsage
  }): void {
    if (!this.llmUsageMeter) return
    try {
      this.llmUsageMeter.recordUsage({
        callContext,
        model: config.model,
        provider: this.profile.agentProvider,
        callKind,
        usage,
      })
    } catch (error) {
      logger.warn("Failed to meter an LLM call", error)
    }
  }

  private buildMetadata({
    config,
    callContext,
    schema,
    telemetryMetadata,
  }: {
    config: LLMConfig
    callContext: LLMCallContext
    schema?: JSONSchema7
    telemetryMetadata: TelemetryMetadata
  }): SpanAttributes {
    return removeNullish({
      // Our trace id groups all the turns of a run; the trace backend shows it
      // as a session, and TRACE_URL_TEMPLATE links to it by this id.
      sessionId: callContext.traceId,
      agentSessionId: callContext.agentSessionId,
      parentSessionId: callContext.parentSessionId,
      userId: `o:${callContext.organizationId} / p:${callContext.projectId}`,
      currentTurn: callContext.currentTurn,
      outputSchema: JSON.stringify(schema),
      availableTools: JSON.stringify(config.tools),
      spanLabel: callContext.spanLabel,
      // The context above keeps its keys: the trace backend reads sessionId and userId as is.
      ...telemetrySpanAttributes(telemetryMetadata),
    })
  }

  /** Names the turn by its rank: the assistant messages before it, plus this one. */
  private streamFunctionId(messages: LLMChatMessage[]): string {
    const turns = messages.filter((message) => message.role === "assistant").length + 1
    return `LLMProvider.streamChatResponse [${turns} turn(s)]`
  }

  /**
   * Text of the last user message, so a trace backend can show the turn's
   * question instead of the whole prompt.
   */
  private userMessageForTelemetry(messages: LLMChatMessage[]): string | undefined {
    const lastUserMessage = [...messages].reverse().find((message) => message.role === "user")
    if (!lastUserMessage) return undefined
    if (typeof lastUserMessage.content === "string") return lastUserMessage.content
    const text = lastUserMessage.content
      .map((part) => (part.type === "text" ? part.text : `[${part.type}]`))
      .join("\n")
    return text || undefined
  }

  /**
   * The messages sent to the model: system messages are left out (the system
   * prompt is passed apart) and every other message is sent as an assistant
   * or a user message. Throws when no message is left.
   */
  private toConversationMessages(messages: LLMChatMessage[], action: string): LLMChatMessage[] {
    const conversationMessages = messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content,
      })) as LLMChatMessage[]
    if (conversationMessages.length === 0) {
      throw new Error(`Cannot ${action}: no valid messages provided`)
    }
    return conversationMessages
  }

  private checkModel(config: LLMConfig): void {
    const provider = AgentModelToAgentProvider[config.model]
    if (provider !== this.profile.agentProvider)
      throw new NotImplementedException(
        `DEV - missing or invalid association between agent provider (${provider}) and agent model (${config.model})`,
      )
  }

  /**
   * A model this profile serves. A model of another provider, or no model at
   * all (a config carries a plain string), throws.
   */
  private profileModel(agentModel: string) {
    if (AgentModelToAgentProvider[agentModel as AgentModel] !== this.profile.agentProvider)
      throw new NotImplementedException(
        `DEV - model ${agentModel} is not served by provider ${this.profile.agentProvider}`,
      )
    return this.profile.models[agentModel as AgentModelOf<Provider>]
  }
}
