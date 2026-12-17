import type { AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Logger, Optional } from "@nestjs/common"
import { trace } from "@opentelemetry/api"
import { generateText, jsonSchema, Output } from "ai"
import type {
  AdditionalMetadata,
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
  LLMProvider,
  ProviderMetadata,
  TelemetryMetadata,
} from "@/common/interfaces/llm-provider.interface"
import { removeNullish } from "@/common/utils/remove-nullish"
import {
  messagesFromModelMessages,
  toolsFromToolSet,
} from "@/external/llm/ai-sdk/ai-sdk-harness-adapter"
import { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { AISDKLLMErrorsMgmt } from "@/external/llm/ai-sdk/ai-sdk-llm-errors-mgmt"
import type { AISDKLLMFetchMgmt } from "@/external/llm/ai-sdk/ai-sdk-llm-fetch-mgmt"
import type { AISDKLLMModelMgmt } from "@/external/llm/ai-sdk/ai-sdk-llm-model-mgmt"
import { AiSdkModelGateway, BackoffRetry, type ModelTarget } from "@/external/llm/gateway"
import {
  AgentTurn,
  hasTokenCounts,
  LeakedToolCallRecovery,
  MalformedArgumentsRepair,
  RepeatedStepTextFilter,
  stopPolicyFor,
  sumTokenUsage,
  type TokenUsage,
  ToolBox,
} from "@/external/llm/harness"
import { HarnessTracer } from "@/external/llm/telemetry/harness-tracer"
import type { LlmUsageCallKind } from "@/external/llm/usage/llm-usage.entity"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"
import type { ModelEndpointSettings } from "@/external/llm/workspace-models/model-endpoint.types"

const logger = new Logger("AISDKLLMProviderBase")

// Upper bound on the tokens one streamed step can generate, reasoning
// included. A model can loop on one token without end (observed with Gemma
// 4 after a tool call): without a bound, the generation runs for minutes.
export const MAX_STREAM_OUTPUT_TOKENS = 16384

/**
 * The calls a provider answers through the AI SDK: a streamed chat turn, a
 * plain text generation and a structured output. Everything about the model
 * itself (choice, options, middleware, output cleaning) lives in
 * {@link AISDKLLMModelMgmt}, and the fetch it is reached through in
 * {@link AISDKLLMFetchMgmt}.
 */
export abstract class AISDKLLMProviderBase<Provider extends AgentProvider = AgentProvider>
  extends AISDKLLMErrorsMgmt<Provider>
  implements LLMProvider
{
  /**
   * The token meter, when one is wired in (ADR 0033). It is optional so a
   * provider built without it — the test providers, built with `new` — simply
   * does not meter. Providers that have their own constructor forward it to
   * {@link super}; the rest inherit this constructor and are injected directly.
   */
  private readonly llmUsageMeter?: LlmUsageMeter

  constructor(@Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter) {
    super()
    this.llmUsageMeter = llmUsageMeter
  }

  /** What the provider says of itself, sent under `provider.*`. Providers add their own. */
  getProviderMetadata(): ProviderMetadata {
    return { name: this.getAgentProvider() }
  }

  /**
   * The server the call goes to, when it is not the one the provider knows by itself. Only the
   * self-hosted providers have one (see `AISDKVllmProviderBase`). Resolved once per call, before
   * the model is built.
   */
  protected async resolveEndpoint(_args: {
    config: LLMConfig
    callContext: LLMCallContext
  }): Promise<ModelEndpointSettings | undefined> {
    return undefined
  }

  /**
   * The config of the call once the provider settled what depends on the workspace (the zone of a
   * Gemini model). Resolved first, so the telemetry and the model read the same config.
   */
  protected async resolveConfig({
    config,
  }: {
    config: LLMConfig
    callContext: LLMCallContext
  }): Promise<LLMConfig> {
    return config
  }

  /**
   * Best-effort: records the usage of a call in the meter, when one is wired
   * in. A metering failure never breaks the LLM call — it is only logged.
   */
  protected override meterUsage({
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
        provider: this.getAgentProvider(),
        callKind,
        usage,
      })
    } catch (error) {
      logger.warn("Failed to meter an LLM call", error)
    }
  }

  /** All the metadata of a call: the caller's, then the provider and model levels. */
  private getTelemetryMetadata(
    config: LLMConfig,
    additionalMetadata: AdditionalMetadata,
  ): TelemetryMetadata {
    return {
      ...additionalMetadata,
      provider: this.getProviderMetadata(),
      model: this.getModelMetadata(config),
    }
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
    const config = await this.resolveConfig({ config: requestedConfig, callContext })
    const callOrigin = config.tools
      ? CallOrigin.streamChatResponse_withTools
      : CallOrigin.streamChatResponse
    this.checkConfigProviderAndModel(config)
    const aiSDKMessages = this.toConversationMessages(messages, "stream response")

    const systemMessage = messages.find((msg) => msg.role === "system")?.content
    const functionId = this.buildFunctionIdForStreamChatResponse(aiSDKMessages)
    const telemetryMetadata = this.getTelemetryMetadata(config, additionalMetadata)
    const endpoint = await this.resolveEndpoint({ config, callContext })
    const { temperature, providerOptions } = this.buildSpecificProviderOptions({ config })
    const target: ModelTarget = {
      model: this.getLanguageModel({ config, callOrigin, callContext, endpoint }),
      temperature,
      providerOptions: providerOptions as ModelTarget["providerOptions"],
    }
    const systemPrompt = this.applySpecificToSystemPrompt({
      systemPrompt: systemMessage || config.systemPrompt || "",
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
        strictTools: this.supportsStrictTools(),
      }),
      toolBox: new ToolBox(toolsFromToolSet(config.tools, config)),
      stopPolicy: stopPolicyFor(config),
      tracer: new HarnessTracer({
        functionId,
        metadata: removeNullish({
          ...this.buildMetadata({ config, callContext, telemetryMetadata }),
          userMessage: this.buildUserMessageForTelemetry(aiSDKMessages),
        }),
        model: { provider: target.model.provider, modelId: target.model.modelId },
        settings: { maxOutputTokens: MAX_STREAM_OUTPUT_TOKENS, temperature, maxRetries: 2 },
        agentModel: config.model,
      }),
      // Arguments the model broke (invalid JSON) are regenerated through
      // structured output instead of being lost.
      repair: new MalformedArgumentsRepair({
        gateway: sideGateway,
        onUsage: meterInternalUsage,
        log: this.malformedToolCallLogger,
      }),
      leakedToolCallRecovery: new LeakedToolCallRecovery({
        gateway: sideGateway,
        onUsage: meterInternalUsage,
        log: this.leakedToolCallLogger,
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
        messages: messagesFromModelMessages(aiSDKMessages),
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

  async generateText(args: {
    prompt: string
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): Promise<string> {
    return this.withRetryOnSpecificErrors({
      config: args.config,
      callOrigin: CallOrigin.generateText,
      call: (config) => this.generateTextOnce({ ...args, config }),
    })
  }

  private async generateTextOnce({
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
    const config = await this.resolveConfig({ config: requestedConfig, callContext })
    const callOrigin = CallOrigin.generateText
    this.checkConfigProviderAndModel(config)
    const telemetryMetadata = this.getTelemetryMetadata(config, additionalMetadata)
    const endpoint = await this.resolveEndpoint({ config, callContext })
    const result = await generateText({
      model: this.getLanguageModelWithRawCapture({ config, callOrigin, callContext, endpoint }),
      system: config.systemPrompt,
      prompt,
      maxRetries: this.getMaxRetries(config),
      experimental_telemetry: {
        isEnabled: true,
        functionId: "LLMProvider.generateText",
        metadata: this.buildMetadata({ config, callContext, telemetryMetadata }),
      },
      ...this.buildSpecificProviderOptions({ config }),
    })
    this.meterUsage({ callContext, config, callKind: "internal", usage: result.totalUsage })
    return result.text
  }

  async generateStructuredOutput(args: {
    message: LLMChatMessage
    schema: Record<string, unknown>
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): Promise<Record<string, unknown>> {
    return this.withRetryOnSpecificErrors({
      config: args.config,
      callOrigin: CallOrigin.generateStructuredOutput,
      call: (config) => this.generateStructuredOutputOnce({ ...args, config }),
    })
  }

  private async generateStructuredOutputOnce({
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
    const config = await this.resolveConfig({ config: requestedConfig, callContext })
    const callOrigin = CallOrigin.generateStructuredOutput
    this.checkConfigProviderAndModel(config)
    message = this.applySpecificToStructuredOutputMessage({ message, config })

    const aiSDKMessages = this.toConversationMessages([message], "generate structured output")
    const telemetryMetadata = this.getTelemetryMetadata(config, additionalMetadata)
    const endpoint = await this.resolveEndpoint({ config, callContext })
    const result = await generateText({
      model: this.getLanguageModelWithRawCapture({ config, callOrigin, callContext, endpoint }),
      messages: aiSDKMessages,
      system: config.systemPrompt,
      maxRetries: this.getMaxRetries(config),
      output: Output.object({
        schema: jsonSchema<Record<string, unknown>>(schema),
      }),
      experimental_telemetry: {
        isEnabled: true,
        functionId: "LLMProvider.generateStructuredOutput",
        metadata: this.buildMetadata({
          config,
          callContext,
          schema,
          telemetryMetadata,
        }),
      },
      ...this.buildSpecificProviderOptions({ config }),
    })
    this.meterUsage({
      callContext,
      config,
      callKind: "internal",
      usage: result.totalUsage,
    })
    return this.readStructuredOutput(result)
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
}
