import type {
  LanguageModelV3CallOptions,
  LanguageModelV3Content,
  LanguageModelV3StreamPart,
  LanguageModelV3Usage,
} from "@ai-sdk/provider"
import {
  type FinishReason,
  LeakedToolCallDetector,
  type ModelGateway,
  type ModelOutputPart,
  type ModelRequest,
  type ModelResponseInfo,
  type ModelResult,
  type ModelStreamEvent,
  type ObjectResult,
  type ObjectSchema,
  OutputSanitizer,
  type RawExchange,
  StreamingOutputSanitizer,
  StructuredOutputError,
  type TokenUsage,
} from "@/external/llm/harness"
import type { ModelTarget } from "./model-target"
import { toJsonSchema, toModelTools } from "./model-tools"
import { PromptConverter } from "./prompt-converter"
import {
  extractTextFromContent,
  extractTextFromStreamChunks,
  groupStreamChunksForReadability,
} from "./raw-stream-chunks"
import type { RetryPolicy } from "./retry-policy"
import { UnfinishedToolCallTracker } from "./unfinished-tool-call-tracker"
import { UrlDownloader } from "./url-downloader"

export type AiSdkModelGatewayOptions = {
  /** Calls the model, and calls it again when the policy allows it. It holds the model. */
  retryPolicy: RetryPolicy
  /** Asks the provider to constrain tool arguments to their schema (Vertex Gemini). */
  strictTools?: boolean
  downloader?: UrlDownloader
}

/** Our usage, from the one an AI SDK model reports. */
export function toTokenUsage(usage: LanguageModelV3Usage): TokenUsage {
  const { inputTokens, outputTokens } = usage
  return {
    inputTokens: inputTokens.total,
    inputTokenDetails: {
      noCacheTokens: inputTokens.noCache,
      cacheReadTokens: inputTokens.cacheRead,
      cacheWriteTokens: inputTokens.cacheWrite,
    },
    outputTokens: outputTokens.total,
    outputTokenDetails: { textTokens: outputTokens.text, reasoningTokens: outputTokens.reasoning },
    totalTokens:
      inputTokens.total === undefined && outputTokens.total === undefined
        ? undefined
        : (inputTokens.total ?? 0) + (outputTokens.total ?? 0),
  }
}

const NO_USAGE: TokenUsage = toTokenUsage({
  inputTokens: {
    total: undefined,
    noCache: undefined,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: undefined, text: undefined, reasoning: undefined },
})

/**
 * The JSON object a model wrote. Some models (Gemma, MedGemma) do not honour
 * the response format and wrap the object in a code fence or a sentence: the
 * outermost braces are then taken.
 */
export function readJsonObject(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch (error) {
    const start = text.indexOf("{")
    const end = text.lastIndexOf("}")
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1))
      } catch {
        // The error of the whole text is the one reported.
      }
    }
    throw new StructuredOutputError("invalid_json", text, { cause: error })
  }
}

const asText = (body: unknown): string => (typeof body === "string" ? body : JSON.stringify(body))

/**
 * The gateway on an AI SDK model (`LanguageModelV3`). It does what the AI
 * SDK's core did around a call: it turns the request into the model's
 * prompt, downloads the files the model does not read by URL, retries, and
 * reads the answer back. It also cleans the text of the tokens models leak,
 * emits the tool calls a provider dropped, and keeps the raw exchange.
 */
export class AiSdkModelGateway implements ModelGateway {
  private readonly retryPolicy: RetryPolicy
  private readonly strictTools: boolean
  private readonly downloader: UrlDownloader
  private readonly sanitizer = new OutputSanitizer()
  private readonly leakedToolCallDetector = new LeakedToolCallDetector()

  constructor(options: AiSdkModelGatewayOptions) {
    this.retryPolicy = options.retryPolicy
    this.strictTools = options.strictTools ?? false
    this.downloader = options.downloader ?? new UrlDownloader()
  }

  async *streamStep(request: ModelRequest): AsyncGenerator<ModelStreamEvent> {
    const promptConverter = new PromptConverter(this.downloader)
    // Only the start of the stream is retried: a stream that fails halfway
    // has already given part of its answer.
    const { stream, request: wireRequest } = await this.retryPolicy.run(async (target) =>
      target.model.doStream(await this.callOptions({ target, request, promptConverter })),
    )
    const reader = new StepStreamReader()
    const rawChunks: unknown[] = []
    const tracker = new UnfinishedToolCallTracker()
    const streamReader = stream.getReader()
    let streamDone = false
    try {
      for (;;) {
        const { done, value: chunk } = await streamReader.read()
        if (done) break
        rawChunks.push(chunk)
        for (const part of [...tracker.before(chunk), chunk]) yield* reader.read(part)
      }
      streamDone = true
      yield* reader.end()
    } finally {
      // Stopped before the end (the client left, or the stream failed): the
      // request to the model is cancelled.
      if (!streamDone) await streamReader.cancel().catch(() => {})
      streamReader.releaseLock()
    }
    const originalText = extractTextFromStreamChunks(rawChunks)
    yield {
      type: "finish",
      result: {
        parts: reader.parts,
        usage: reader.usage,
        finishReason: reader.finishReason,
        raw: this.rawExchange({
          request: wireRequest?.body,
          response: JSON.stringify(groupStreamChunksForReadability(rawChunks)),
          originalText,
        }),
        leakedToolCalls: this.leakedToolCallDetector.find(originalText),
        recoveredUnfinishedToolCalls: tracker.emitted(),
        response: reader.response,
      },
    }
  }

  async generate(request: ModelRequest): Promise<ModelResult> {
    return this.generateWith(request)
  }

  async generateObject<Value>(
    request: ModelRequest & { schema: ObjectSchema<Value> },
  ): Promise<ObjectResult<Value>> {
    const result = await this.generateWith(request, {
      type: "json",
      schema: (await toJsonSchema(request.schema)) as never,
    })
    const text = textOf(result.parts)
    const value = readJsonObject(text)
    const parsed = request.schema.parse(value)
    if (!parsed.success)
      throw new StructuredOutputError("schema_mismatch", text, { cause: parsed.error })
    return {
      object: parsed.value,
      text,
      usage: result.usage,
      raw: result.raw,
      response: result.response,
    }
  }

  private async generateWith(
    request: ModelRequest,
    responseFormat?: LanguageModelV3CallOptions["responseFormat"],
  ): Promise<ModelResult> {
    const promptConverter = new PromptConverter(this.downloader)
    const result = await this.retryPolicy.run(async (target) =>
      target.model.doGenerate({
        ...(await this.callOptions({ target, request, promptConverter })),
        responseFormat,
      }),
    )
    const originalText = extractTextFromContent(result.content)
    return {
      parts: result.content.flatMap((part) => this.toOutputPart(part)),
      usage: toTokenUsage(result.usage),
      finishReason: result.finishReason.unified,
      raw: this.rawExchange({
        request: result.request?.body,
        response: asText(result.response?.body ?? result.content),
        originalText,
      }),
      leakedToolCalls: this.leakedToolCallDetector.find(originalText),
      recoveredUnfinishedToolCalls: [],
      response: {
        id: result.response?.id,
        modelId: result.response?.modelId,
        timestamp: result.response?.timestamp,
      },
    }
  }

  private async callOptions({
    target,
    request,
    promptConverter,
  }: {
    target: ModelTarget
    request: ModelRequest
    promptConverter: PromptConverter
  }): Promise<LanguageModelV3CallOptions> {
    return {
      prompt: await promptConverter.convert({
        system: request.system,
        messages: request.messages,
        model: target.model,
      }),
      maxOutputTokens: request.maxOutputTokens,
      temperature: target.temperature,
      providerOptions: target.providerOptions,
      ...(await toModelTools(request.tools, { strict: this.strictTools })),
    }
  }

  private toOutputPart(part: LanguageModelV3Content): ModelOutputPart[] {
    switch (part.type) {
      case "text":
        return [
          {
            type: "text",
            text: this.sanitizer.sanitize(part.text),
            providerMetadata: part.providerMetadata,
          },
        ]
      case "reasoning":
        return [{ type: "reasoning", text: part.text, providerMetadata: part.providerMetadata }]
      case "tool-call":
        return [
          {
            type: "tool-call",
            callId: part.toolCallId,
            toolName: part.toolName,
            rawInput: part.input,
            providerMetadata: part.providerMetadata,
          },
        ]
      default:
        return []
    }
  }

  private rawExchange({
    request,
    response,
    originalText,
  }: {
    request: unknown
    response: string
    originalText: string
  }): RawExchange {
    const strippedText = this.sanitizer.sanitize(originalText)
    return {
      ...(request !== undefined ? { request: asText(request) } : {}),
      response,
      ...(strippedText !== originalText ? { strippedResponse: strippedText } : {}),
    }
  }
}

const textOf = (parts: readonly ModelOutputPart[]): string =>
  parts.map((part) => (part.type === "text" ? part.text : "")).join("")

type TextBlock = Extract<ModelOutputPart, { type: "text" | "reasoning" }>

/**
 * Reads the parts of one streamed call: cleans each text block as it comes,
 * and records the parts of the answer as the AI SDK did, so they can be
 * replayed to the model with what the provider attached to them.
 */
class StepStreamReader {
  readonly parts: ModelOutputPart[] = []
  usage: TokenUsage = NO_USAGE
  finishReason: FinishReason = "other"
  response: ModelResponseInfo = {}

  private readonly openBlocks = new Map<string, TextBlock>()
  private textSanitizer: { id: string; sanitizer: StreamingOutputSanitizer } | null = null;

  *read(part: LanguageModelV3StreamPart): Generator<ModelStreamEvent> {
    switch (part.type) {
      case "text-start":
        yield* this.flushText()
        this.textSanitizer = { id: part.id, sanitizer: new StreamingOutputSanitizer() }
        this.openBlock(part.id, "text", part.providerMetadata)
        return
      case "text-delta": {
        // A delta that arrives without its text start is cleaned too.
        if (this.textSanitizer?.id !== part.id) {
          yield* this.flushText()
          this.textSanitizer = { id: part.id, sanitizer: new StreamingOutputSanitizer() }
        }
        const cleaned = this.textSanitizer.sanitizer.feed(part.delta)
        yield* this.appendText(part.id, cleaned, part.providerMetadata)
        return
      }
      case "text-end":
        yield* this.flushText()
        this.closeBlock(part.id, part.providerMetadata)
        return
      case "reasoning-start":
        this.openBlock(part.id, "reasoning", part.providerMetadata)
        return
      case "reasoning-delta": {
        const block = this.openBlocks.get(part.id) ?? this.openBlock(part.id, "reasoning")
        block.text += part.delta
        block.providerMetadata = part.providerMetadata ?? block.providerMetadata
        if (part.delta) yield { type: "reasoning", text: part.delta }
        return
      }
      case "reasoning-end":
        this.closeBlock(part.id, part.providerMetadata)
        return
      case "tool-call":
        if (part.providerExecuted) return
        this.parts.push({
          type: "tool-call",
          callId: part.toolCallId,
          toolName: part.toolName,
          rawInput: part.input,
          providerMetadata: part.providerMetadata,
        })
        yield {
          type: "tool-call",
          callId: part.toolCallId,
          toolName: part.toolName,
          rawInput: part.input,
        }
        return
      case "response-metadata":
        this.response = { id: part.id, modelId: part.modelId, timestamp: part.timestamp }
        return
      case "finish":
        this.usage = toTokenUsage(part.usage)
        this.finishReason = part.finishReason.unified
        return
      case "error":
        throw part.error
      default:
        return
    }
  }

  /** Releases the text still held at the end of the stream. */
  *end(): Generator<ModelStreamEvent> {
    yield* this.flushText()
  }

  private *flushText(): Generator<ModelStreamEvent> {
    if (!this.textSanitizer) return
    const { id, sanitizer } = this.textSanitizer
    this.textSanitizer = null
    yield* this.appendText(id, sanitizer.flush())
  }

  private *appendText(
    id: string,
    text: string,
    providerMetadata?: ModelOutputPart["providerMetadata"],
  ): Generator<ModelStreamEvent> {
    const block = this.openBlocks.get(id) ?? this.openBlock(id, "text")
    block.text += text
    block.providerMetadata = providerMetadata ?? block.providerMetadata
    if (text) yield { type: "text", text }
  }

  private openBlock(
    id: string,
    type: TextBlock["type"],
    providerMetadata?: ModelOutputPart["providerMetadata"],
  ): TextBlock {
    const block: TextBlock = { type, text: "", providerMetadata }
    this.openBlocks.set(id, block)
    this.parts.push(block)
    return block
  }

  private closeBlock(id: string, providerMetadata?: ModelOutputPart["providerMetadata"]): void {
    const block = this.openBlocks.get(id)
    if (!block) return
    block.providerMetadata = providerMetadata ?? block.providerMetadata
    this.openBlocks.delete(id)
  }
}
