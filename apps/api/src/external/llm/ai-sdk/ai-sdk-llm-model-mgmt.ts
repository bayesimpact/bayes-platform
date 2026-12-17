import type { LanguageModelV3 } from "@ai-sdk/provider"
import {
  type AgentModel,
  type AgentModelDeprecation,
  type AgentModelOf,
  AgentModelToAgentProvider,
  type AgentProvider,
} from "@bayes-platform/api-contracts"
import { Logger, NotImplementedException } from "@nestjs/common"
import { trace } from "@opentelemetry/api"
import { wrapLanguageModel } from "ai"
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
import {
  type CallOrigin,
  extractTextFromContent,
  extractTextFromStreamChunks,
  RAW_LLM_REQUEST_ATTR,
  RAW_LLM_RESPONSE_ATTR,
  RAW_LLM_RESPONSE_STRIPPED_ATTR,
} from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { AISDKLLMToolsMgmt } from "@/external/llm/ai-sdk/ai-sdk-llm-tools-mgmt"
import { groupStreamChunksForReadability } from "@/external/llm/gateway/raw-stream-chunks"
import {
  type LeakedToolCall,
  OutputSanitizer,
  RepeatedStepTextFilter,
  type StreamingOutputSanitizer,
} from "@/external/llm/harness"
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

/** The parts of an AI SDK stream the {@link RepeatedStepTextFilter} reads. */
export type StreamPartLike =
  | { type: "start-step" }
  | { type: "finish-step" }
  | { type: "text-delta"; text: string }
  | { type: string }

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

  private readonly outputSanitizer = new OutputSanitizer()

  /** See {@link OutputSanitizer}. */
  protected sanitize(text: string): string {
    return this.outputSanitizer.sanitize(text)
  }

  /** See {@link StreamingOutputSanitizer}. One sanitizer per text block. */
  protected createStreamSanitizer(): StreamingOutputSanitizer {
    return this.outputSanitizer.stream()
  }

  /** See {@link groupStreamChunksForReadability}. */
  protected groupStreamChunksForReadability(chunks: unknown[]): unknown[] {
    return groupStreamChunksForReadability(chunks)
  }

  /**
   * A {@link RepeatedStepTextFilter} fed with the parts of an AI SDK stream.
   * One filter per stream.
   */
  protected createRepeatedStepTextFilter(): {
    feed(part: StreamPartLike): string
    flush(): string
    dropped(): string[]
  } {
    const filter = new RepeatedStepTextFilter()
    return {
      feed(part) {
        switch (part.type) {
          case "start-step":
            return filter.startStep()
          case "finish-step":
            return filter.endStep()
          case "text-delta":
            return filter.text((part as { text: string }).text)
          default:
            return ""
        }
      },
      flush: () => filter.flush(),
      dropped: () => filter.dropped(),
    }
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

  protected getLanguageModelWithRawCapture(args: {
    config: LLMConfig
    callOrigin: CallOrigin
    callContext: LLMCallContext
    endpoint?: ModelEndpointSettings
    /**
     * Request-scoped sink for tool calls the model verbalized in the text
     * channel. The sanitizer removes the tag before anything downstream sees
     * it, so the raw leak has to be captured here, in the middleware.
     */
    leakedToolCalls?: LeakedToolCall[]
  }): LanguageModelV3 {
    const baseModel = this.getLanguageModel(args)
    // Logs the tool calls the model verbalized in its text, for generate and
    // stream alike (the stream calls it from a plain method, where `this` is
    // not the provider).
    const logLeaked = ({ originalText }: { originalText: string }) =>
      this.logLeakedToolCalls({
        originalText,
        config: args.config,
        leakedToolCalls: args.leakedToolCalls,
      })
    return wrapLanguageModel({
      model: baseModel,
      middleware: {
        specificationVersion: "v3",
        wrapGenerate: async ({ doGenerate }) => {
          const result = await doGenerate()
          try {
            const activeSpan = trace.getActiveSpan()
            const req = result.request?.body
            if (req !== undefined) {
              activeSpan?.setAttribute(
                RAW_LLM_REQUEST_ATTR,
                typeof req === "string" ? req : JSON.stringify(req),
              )
            }
            const raw = result.response?.body ?? result.content
            const rawStr = typeof raw === "string" ? raw : JSON.stringify(raw)
            activeSpan?.setAttribute(RAW_LLM_RESPONSE_ATTR, rawStr)
            const originalText = extractTextFromContent(result.content)
            if (originalText !== "") {
              const strippedText = this.sanitize(originalText)
              if (strippedText !== originalText) {
                activeSpan?.setAttribute(RAW_LLM_RESPONSE_STRIPPED_ATTR, strippedText)
              }
              logLeaked({ originalText })
            }
          } catch {
            // never let telemetry capture break the generation
          }
          // Apply thought-token stripping to text parts so downstream code
          // (ai-sdk consumers, our wrapper methods) sees cleaned content.
          try {
            if (Array.isArray(result.content)) {
              // biome-ignore lint/suspicious/noExplicitAny: content shape varies by provider
              ;(result as any).content = result.content.map((part: unknown) => {
                if (
                  typeof part === "object" &&
                  part !== null &&
                  (part as { type?: unknown }).type === "text" &&
                  typeof (part as { text?: unknown }).text === "string"
                ) {
                  const original = (part as { text: string }).text
                  return { ...part, text: this.sanitize(original) }
                }
                return part
              })
            }
          } catch {
            // never let token stripping break the generation
          }
          return result
        },
        wrapStream: async ({ doStream }) => {
          const { stream, ...rest } = await doStream()
          try {
            const req = rest.request?.body
            if (req !== undefined) {
              trace
                .getActiveSpan()
                ?.setAttribute(
                  RAW_LLM_REQUEST_ATTR,
                  typeof req === "string" ? req : JSON.stringify(req),
                )
            }
          } catch {
            // never let telemetry capture break the stream
          }
          const rawChunks: unknown[] = []
          let stripper: StreamingOutputSanitizer | null = null
          // `transform` and `flush` below are plain methods: `this` is not the provider there.
          const createStreamSanitizer = () => this.createStreamSanitizer()
          const sanitize = (text: string) => this.sanitize(text)
          const groupStreamChunksForReadability = (chunks: unknown[]) =>
            this.groupStreamChunksForReadability(chunks)
          let currentTextId: string | undefined
          // A tool call whose arguments never parsed as JSON is dropped by the
          // OpenAI chat provider: the tracker emits it so the SDK can repair
          // it or report it to the model.
          const unfinishedToolCalls = this.createUnfinishedToolCallTracker()
          const transformed = stream.pipeThrough(
            new TransformStream({
              transform(chunk, controller) {
                // biome-ignore lint/suspicious/noExplicitAny: stream chunk shape varies by provider
                const c = chunk as any
                rawChunks.push(chunk)
                for (const part of unfinishedToolCalls.before(chunk)) controller.enqueue(part)
                if (c?.type === "text-start") {
                  stripper = createStreamSanitizer()
                  currentTextId = typeof c.id === "string" ? c.id : undefined
                  controller.enqueue(chunk)
                } else if (c?.type === "text-delta" && typeof c.delta === "string") {
                  // A delta that arrives without its text-start is cleaned too.
                  if (stripper === null) {
                    stripper = createStreamSanitizer()
                    currentTextId = typeof c.id === "string" ? c.id : undefined
                  }
                  const cleaned = stripper.feed(c.delta)
                  if (cleaned) controller.enqueue({ ...c, delta: cleaned })
                } else if (c?.type === "text-end") {
                  if (stripper !== null) {
                    const tail = stripper.flush()
                    if (tail) {
                      controller.enqueue(
                        currentTextId !== undefined
                          ? { type: "text-delta", id: currentTextId, delta: tail }
                          : { type: "text-delta", delta: tail },
                      )
                    }
                    stripper = null
                    currentTextId = undefined
                  }
                  controller.enqueue(chunk)
                } else {
                  controller.enqueue(chunk)
                }
              },
              flush(controller) {
                if (stripper !== null) {
                  const tail = stripper.flush()
                  if (tail) {
                    controller.enqueue(
                      currentTextId !== undefined
                        ? { type: "text-delta", id: currentTextId, delta: tail }
                        : { type: "text-delta", delta: tail },
                    )
                  }
                  stripper = null
                  currentTextId = undefined
                }
                try {
                  const grouped = groupStreamChunksForReadability(rawChunks)
                  const groupedStr = JSON.stringify(grouped)
                  const activeSpan = trace.getActiveSpan()
                  activeSpan?.setAttribute(RAW_LLM_RESPONSE_ATTR, groupedStr)
                  const emittedToolCalls = unfinishedToolCalls.emitted()
                  if (emittedToolCalls.length > 0) {
                    activeSpan?.setAttribute(
                      "llm.tool_call.emitted_from_unfinished_input",
                      emittedToolCalls.join(","),
                    )
                    logger.warn("Emitted tool calls the provider dropped for malformed arguments", {
                      model: args.config.model,
                      toolNames: emittedToolCalls,
                    })
                  }
                  const originalText = extractTextFromStreamChunks(rawChunks)
                  if (originalText !== "") {
                    const strippedText = sanitize(originalText)
                    if (strippedText !== originalText) {
                      activeSpan?.setAttribute(RAW_LLM_RESPONSE_STRIPPED_ATTR, strippedText)
                    }
                    logLeaked({ originalText })
                  }
                } catch {
                  // never let telemetry capture break the stream
                }
              },
            }),
          )
          return { stream: transformed, ...rest }
        },
      },
    })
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

  /**
   * Reads the object of a structured output call. By default it is the output
   * the AI SDK parsed against the schema; a provider whose model does not
   * honour the response format reads the text instead
   * (see {@link parseStructuredOutputText}).
   */
  protected readStructuredOutput(result: {
    text: string
    output: Record<string, unknown>
  }): Record<string, unknown> {
    return result.output
  }

  /**
   * Parses the JSON object a model wrote as text. The object may be wrapped in
   * a code fence or surrounded by a sentence, so the outermost braces are
   * taken. Throws a readable error when there is no JSON object.
   */
  protected parseStructuredOutputText(text: string): Record<string, unknown> {
    const start = text.indexOf("{")
    const end = text.lastIndexOf("}")
    if (start === -1 || end < start) {
      throw new Error(`Structured output is not a JSON object: ${text.slice(0, 200)}`)
    }
    let parsed: unknown
    try {
      // Text that starts with `{` and ends with `}` only parses to an object.
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch (error) {
      throw new Error(
        `Structured output is not valid JSON: ${error instanceof Error ? error.message : error}`,
      )
    }
    return parsed as Record<string, unknown>
  }
}
