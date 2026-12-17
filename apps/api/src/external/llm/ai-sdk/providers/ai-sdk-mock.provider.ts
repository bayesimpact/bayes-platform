import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3StreamPart,
} from "@ai-sdk/provider"
import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { z } from "zod"
import type {
  LLMChatMessage,
  LLMConfig,
  LLMServiceTier,
  MockValue,
} from "@/common/interfaces/llm-provider.interface"
import { generateRandomFromJSONSchema } from "@/common/test/random-generator"
import { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import {
  defineModelOptions,
  type ModelCall,
  type ModelProfile,
  type ProfileModel,
} from "@/external/llm/ai-sdk/model-profile"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"

export type MockCall = {
  agentId: string | undefined
  callOrigin: CallOrigin
  serviceTier: LLMServiceTier

  prompt: string
  /** Names of the tools DECLARED to the model for this generation. */
  toolNames: string[]
  /** Serialized JSON schema DECLARED per tool for this generation. */
  toolSchemas: Record<string, string>
  /** Serialized JSON schema of the structured output requested, if any. */
  responseFormatSchema?: string
  /** Temperature the model received, if any. */
  temperature?: number
  /** Provider options the model received, if any. */
  providerOptions?: LanguageModelV3CallOptions["providerOptions"]
  /** Output token limit requested for this generation, if any. */
  maxOutputTokens?: number
}

type ResolvedMock =
  | { type: "text"; chunks: string[] }
  | { type: "toolCall"; toolName: string; params: unknown }
  | { type: "textWithToolCall"; text: string; toolName: string; params: unknown }
  | { type: "malformedToolCall"; toolName: string; rawInput: string }
  | { type: "error"; error: Error }

type MockAgentModel = AgentModelOf<AgentProvider._Mock>

/** A stream that sends the parts at once, then ends. */
function streamOf(parts: LanguageModelV3StreamPart[]): ReadableStream<LanguageModelV3StreamPart> {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      controller.close()
    },
  })
}

/**
 * The scripted model of the tests: the answers are queued by agent, and every
 * call is recorded. Without a queued answer, it answers a default text, or a
 * random object that fits the requested JSON Schema.
 */
export class MockProfile implements ModelProfile<AgentProvider._Mock> {
  readonly agentProvider = AgentProvider._Mock
  private readonly queuesByAgentId = new Map<string, MockValue[]>()
  private readonly calls: MockCall[] = []
  private toolCallCounter = 0

  addTextTurn(agentId: string, ...values: string[]): void {
    this.enqueue(
      agentId,
      values.map((value) => ({ type: "text", value })),
    )
  }
  addObjectTurn(agentId: string, ...values: unknown[]): void {
    this.enqueue(
      agentId,
      values.map((value) => ({ type: "object", value })),
    )
  }
  addStreamTurn(agentId: string, ...values: string[][]): void {
    this.enqueue(
      agentId,
      values.map((chunks) => ({ type: "stream", chunks })),
    )
  }
  addToolCallTurn(agentId: string, toolName: string, input: unknown = {}): void {
    this.enqueue(agentId, [{ type: "toolCall", toolName, input }])
  }
  /** Text answer + tool call in the SAME generation (fire-and-forget shape). */
  addTextWithToolCallTurn(
    agentId: string,
    text: string,
    toolName: string,
    input: unknown = {},
  ): void {
    this.enqueue(agentId, [{ type: "textWithToolCall", text, toolName, input }])
  }
  /**
   * A tool call whose arguments are not valid JSON, the way the OpenAI chat
   * provider streams it: the arguments arrive, the `tool-call` part never does.
   */
  addMalformedToolCallTurn(agentId: string, toolName: string, rawInput: string): void {
    this.enqueue(agentId, [{ type: "malformedToolCall", toolName, rawInput }])
  }
  /** The next generation fails at the provider, the way a real 400 does. */
  addErrorTurn(agentId: string, error: Error): void {
    this.enqueue(agentId, [{ type: "error", error }])
  }
  /** The next `times` generations fail, each with a freshly built error. */
  addErrorTurns(agentId: string, times: number, buildError: () => Error): void {
    this.enqueue(
      agentId,
      Array.from({ length: times }, () => ({ type: "error" as const, error: buildError() })),
    )
  }
  private enqueue(agentId: string, values: MockValue[]): void {
    const queue = this.queuesByAgentId.get(agentId) ?? []
    queue.push(...values)
    this.queuesByAgentId.set(agentId, queue)
  }

  resetMock(): void {
    this.queuesByAgentId.clear()
    this.calls.length = 0
    this.toolCallCounter = 0
  }

  getCalls(): readonly MockCall[] {
    return this.calls
  }

  readonly models: Record<MockAgentModel, ProfileModel> = {
    [AgentModel._Mock]: {
      options: defineModelOptions(z.object({ temperature: z.number().min(0).max(2) }), {
        temperature: 0,
      }),
      infos: {},
    },
  }

  /**
   * The mock cannot fetch the storage URLs an extraction run attaches: a
   * message carrying a file or image part is swapped for an inline fake PDF.
   * Text-only messages (e.g. the turn classification) pass through so tests
   * can assert on the prompt.
   */
  adaptStructuredOutputMessage({ message }: { message: LLMChatMessage }): LLMChatMessage {
    const carriesFilePart =
      Array.isArray(message.content) &&
      message.content.some((part) => part.type === "file" || part.type === "image")
    if (!carriesFilePart) return message
    return {
      role: "user",
      content: [
        { type: "text", text: "prompt" },
        {
          type: "file",
          mediaType: "application/pdf",
          data: Buffer.from("%PDF-1.4\n%%EOF"),
          filename: "file1.pdf",
        },
      ],
    }
  }

  languageModel({ config, callOrigin, callContext }: ModelCall): LanguageModelV3 {
    // The scripted answers are queued by agent.
    const agentId = callContext.agentId
    return {
      specificationVersion: "v3",
      provider: "mock-provider",
      modelId: "mock-model-id",
      // Pass file/image URLs through instead of downloading them: attachments
      // are signed storage URLs that are unreachable from the test process.
      supportedUrls: { "*/*": [/.*/] },
      doGenerate: async (options) => {
        const resolved = this.resolve({ mode: "generate", config, callOrigin, agentId, options })
        if (resolved.type === "error") throw resolved.error
        if (resolved.type === "malformedToolCall") {
          throw new Error("malformed tool call turns are only supported in stream mode")
        }
        if (resolved.type === "toolCall") {
          return {
            content: [
              {
                type: "tool-call",
                toolCallId: this.getNextToolCallId(),
                toolName: resolved.toolName,
                input: JSON.stringify(resolved.params),
              },
            ],
            finishReason: { unified: "tool-calls", raw: undefined },
            usage: this.usage,
            warnings: [],
          }
        }
        return {
          content: [
            {
              type: "text",
              text: resolved.type === "textWithToolCall" ? resolved.text : resolved.chunks.join(""),
            },
          ],
          finishReason: { unified: "stop", raw: undefined },
          usage: this.usage,
          warnings: [],
        }
      },
      doStream: async (options) => {
        const resolved = this.resolve({ mode: "stream", config, callOrigin, agentId, options })
        if (resolved.type === "error") throw resolved.error
        return {
          stream:
            resolved.type === "toolCall"
              ? this.toToolCallStream(resolved.toolName, resolved.params)
              : resolved.type === "textWithToolCall"
                ? this.toTextWithToolCallStream(resolved.text, resolved.toolName, resolved.params)
                : resolved.type === "malformedToolCall"
                  ? this.toMalformedToolCallStream(resolved.toolName, resolved.rawInput)
                  : this.toTextStream(resolved.chunks),
        }
      },
    }
  }

  private resolve({
    mode,
    config,
    callOrigin,
    agentId,
    options,
  }: {
    mode: "generate" | "stream"
    config: LLMConfig
    callOrigin: CallOrigin
    agentId: string
    options: LanguageModelV3CallOptions
  }): ResolvedMock {
    this.calls.push({
      agentId,
      callOrigin,
      serviceTier: config.serviceTier,
      prompt: JSON.stringify(options.prompt),
      toolNames: (options.tools ?? []).map((declaredTool) => declaredTool.name),
      toolSchemas: Object.fromEntries(
        (options.tools ?? [])
          .filter((declaredTool) => declaredTool.type === "function")
          .map((declaredTool) => [declaredTool.name, JSON.stringify(declaredTool.inputSchema)]),
      ),
      ...(options.responseFormat?.type === "json" && options.responseFormat.schema !== undefined
        ? { responseFormatSchema: JSON.stringify(options.responseFormat.schema) }
        : {}),
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      ...(options.providerOptions !== undefined
        ? { providerOptions: options.providerOptions }
        : {}),
      ...(options.maxOutputTokens !== undefined
        ? { maxOutputTokens: options.maxOutputTokens }
        : {}),
    })

    const next = agentId !== undefined ? this.queuesByAgentId.get(agentId)?.shift() : undefined
    if (next !== undefined) {
      switch (next.type) {
        case "text":
          return { type: "text", chunks: [next.value] }
        case "object":
          return { type: "text", chunks: [JSON.stringify(next.value)] }
        case "stream":
          return { type: "text", chunks: next.chunks }
        case "toolCall":
          return { type: "toolCall", toolName: next.toolName, params: next.input }
        case "textWithToolCall":
          return {
            type: "textWithToolCall",
            text: next.text,
            toolName: next.toolName,
            params: next.input,
          }
        case "malformedToolCall":
          return { type: "malformedToolCall", toolName: next.toolName, rawInput: next.rawInput }
        case "error":
          return { type: "error", error: next.error }
      }
    }

    const jsonSchema =
      options.responseFormat?.type === "json" ? options.responseFormat.schema : undefined
    const withJsonSchema =
      jsonSchema !== undefined || callOrigin === CallOrigin.generateStructuredOutput
    if (withJsonSchema) {
      const object = jsonSchema
        ? generateRandomFromJSONSchema(jsonSchema)
        : { text: "text-mock-default-value", language: "language-mock-default-value" }
      return { type: "text", chunks: [JSON.stringify(object)] }
    }

    return {
      type: "text",
      chunks: [
        mode === "stream"
          ? "Hello, I'm the stream default mock value!"
          : "Hello, I'm the text default mock value!",
      ],
    }
  }

  private getNextToolCallId(): string {
    this.toolCallCounter += 1
    return `mock-tool-call-${this.toolCallCounter}`
  }

  private toToolCallStream(toolName: string, input: unknown) {
    const parts: LanguageModelV3StreamPart[] = [
      {
        type: "tool-call",
        toolCallId: this.getNextToolCallId(),
        toolName,
        input: JSON.stringify(input),
      },
      {
        type: "finish",
        finishReason: { unified: "tool-calls", raw: undefined },
        usage: this.usage,
      },
    ]
    return streamOf(parts)
  }

  private toTextWithToolCallStream(text: string, toolName: string, input: unknown) {
    const parts: LanguageModelV3StreamPart[] = [
      { type: "text-start", id: "text-1" },
      { type: "text-delta", id: "text-1", delta: text },
      { type: "text-end", id: "text-1" },
      {
        type: "tool-call",
        toolCallId: this.getNextToolCallId(),
        toolName,
        input: JSON.stringify(input),
      },
      {
        type: "finish",
        finishReason: { unified: "tool-calls", raw: undefined },
        usage: this.usage,
      },
    ]
    return streamOf(parts)
  }

  private toMalformedToolCallStream(toolName: string, rawInput: string) {
    const id = this.getNextToolCallId()
    const parts: LanguageModelV3StreamPart[] = [
      { type: "tool-input-start", id, toolName },
      { type: "tool-input-delta", id, delta: rawInput },
      {
        type: "finish",
        finishReason: { unified: "tool-calls", raw: undefined },
        usage: this.usage,
      },
    ]
    return streamOf(parts)
  }

  private toTextStream(chunks: string[]) {
    const parts: LanguageModelV3StreamPart[] = [
      { type: "text-start", id: "text-1" },
      ...chunks.map<LanguageModelV3StreamPart>((delta) => ({
        type: "text-delta",
        id: "text-1",
        delta,
      })),
      { type: "text-end", id: "text-1" },
      {
        type: "finish",
        finishReason: { unified: "stop", raw: undefined },
        usage: this.usage,
      },
    ]
    return streamOf(parts)
  }

  readonly usage = {
    inputTokens: {
      total: 0,
      noCache: 0,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: {
      total: 0,
      text: 0,
      reasoning: undefined,
    },
  }
}

/**
 * The provider of the `_Mock` model, scripted by the tests: `addTextTurn`,
 * `addToolCallTurn` and the others queue its answers, `getCalls` reads what
 * it received.
 */
@Injectable()
export class AISDKMockProvider extends HarnessLlmProvider<AgentProvider._Mock> {
  constructor(@Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter) {
    super(new MockProfile(), llmUsageMeter)
  }

  private get mock(): MockProfile {
    return this.profile as MockProfile
  }

  get usage(): MockProfile["usage"] {
    return this.mock.usage
  }

  addTextTurn(agentId: string, ...values: string[]): void {
    this.mock.addTextTurn(agentId, ...values)
  }
  addObjectTurn(agentId: string, ...values: unknown[]): void {
    this.mock.addObjectTurn(agentId, ...values)
  }
  addStreamTurn(agentId: string, ...values: string[][]): void {
    this.mock.addStreamTurn(agentId, ...values)
  }
  addToolCallTurn(agentId: string, toolName: string, input: unknown = {}): void {
    this.mock.addToolCallTurn(agentId, toolName, input)
  }
  /** Text answer + tool call in the SAME generation (fire-and-forget shape). */
  addTextWithToolCallTurn(
    agentId: string,
    text: string,
    toolName: string,
    input: unknown = {},
  ): void {
    this.mock.addTextWithToolCallTurn(agentId, text, toolName, input)
  }
  /** See {@link MockProfile.addMalformedToolCallTurn}. */
  addMalformedToolCallTurn(agentId: string, toolName: string, rawInput: string): void {
    this.mock.addMalformedToolCallTurn(agentId, toolName, rawInput)
  }
  /** The next generation fails at the provider, the way a real 400 does. */
  addErrorTurn(agentId: string, error: Error): void {
    this.mock.addErrorTurn(agentId, error)
  }
  /** The next `times` generations fail, each with a freshly built error. */
  addErrorTurns(agentId: string, times: number, buildError: () => Error): void {
    this.mock.addErrorTurns(agentId, times, buildError)
  }
  resetMock(): void {
    this.mock.resetMock()
  }
  getCalls(): readonly MockCall[] {
    return this.mock.getCalls()
  }
}
