import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3Content,
  LanguageModelV3GenerateResult,
  LanguageModelV3StreamPart,
} from "@ai-sdk/provider"
import { AgentModel, AgentProvider } from "@bayes-platform/api-contracts"
import { type Span, trace } from "@opentelemetry/api"
import { simulateReadableStream } from "ai"
import { MockLanguageModelV3 } from "ai/test"
import { z } from "zod"
import type {
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
} from "@/common/interfaces/llm-provider.interface"
import type { SpecificProviderOptions } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import {
  CallOrigin,
  RAW_LLM_REQUEST_ATTR,
  RAW_LLM_RESPONSE_ATTR,
  RAW_LLM_RESPONSE_STRIPPED_ATTR,
} from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import {
  AISDKLLMModelMgmt,
  defineModelOptions,
  type ModelInfos,
  type ModelOptions,
} from "@/external/llm/ai-sdk/ai-sdk-llm-model-mgmt"
import type { LeakedToolCall } from "@/external/llm/harness"

const mockConfig: LLMConfig = {
  model: AgentModel._Mock,
  modelOptions: { temperature: 0 },
  systemPrompt: "",
  serviceTier: undefined,
}

const mockCallContext: LLMCallContext = {
  traceId: "trace-id",
  agentSessionId: "agent-session-id",
  currentTurn: 1,
  organizationId: "organization-id",
  projectId: "project-id",
  agentId: "agent-id",
  revision: 1,
}

class TestModelMgmt extends AISDKLLMModelMgmt<AgentProvider._Mock> {
  protected readonly modelInfos: Record<AgentModel._Mock, ModelInfos> = {
    [AgentModel._Mock]: {},
  }
  protected readonly modelOptions: Record<AgentModel._Mock, ModelOptions> = {
    [AgentModel._Mock]: defineModelOptions(z.object({ temperature: z.number() }), {
      temperature: 0,
    }),
  }

  constructor(private readonly model?: LanguageModelV3) {
    super()
  }

  getAgentProvider(): AgentProvider._Mock {
    return AgentProvider._Mock
  }
  getLanguageModel(): LanguageModelV3 {
    if (!this.model) throw new Error("TestModelMgmt was built without a model")
    return this.model
  }

  rawCaptureModelFor(leakedToolCalls?: LeakedToolCall[]): LanguageModelV3 {
    return this.getLanguageModelWithRawCapture({
      config: mockConfig,
      callOrigin: CallOrigin.streamChatResponse_withTools,
      callContext: mockCallContext,
      leakedToolCalls,
    })
  }

  parseStructuredOutputTextFor(text: string): Record<string, unknown> {
    return this.parseStructuredOutputText(text)
  }
  readStructuredOutputFor(result: {
    text: string
    output: Record<string, unknown>
  }): Record<string, unknown> {
    return this.readStructuredOutput(result)
  }
  structuredOutputMessageFor(message: LLMChatMessage): LLMChatMessage {
    return this.applySpecificToStructuredOutputMessage({ message, config: mockConfig })
  }
  specificProviderOptionsFor(config: LLMConfig): SpecificProviderOptions {
    return this.buildSpecificProviderOptions({ config })
  }
}

/** A model that takes no temperature, and options of its own. */
class TestModelMgmtWithoutTemperature extends TestModelMgmt {
  protected readonly modelOptions: Record<AgentModel._Mock, ModelOptions> = {
    [AgentModel._Mock]: defineModelOptions(
      z.object({
        providerOptions: z.object({
          vertex: z.object({ thinkingBudget: z.number(), includeThoughts: z.boolean() }),
        }),
      }),
      { providerOptions: { vertex: { thinkingBudget: 0, includeThoughts: true } } },
    ),
  }
}

/** Applies call settings the model's schema rejects, whatever the call's options. */
class TestModelMgmtWithInvalidConfig extends TestModelMgmt {
  protected applyConfigToModelOptions(): SpecificProviderOptions {
    return { temperature: "hot" } as unknown as SpecificProviderOptions
  }
}

describe("AISDKLLMModelMgmt", () => {
  describe("buildSpecificProviderOptions", () => {
    it("holds the model's default options when the call sets none", () => {
      const { modelOptions: _modelOptions, ...configWithoutOptions } = mockConfig

      expect(new TestModelMgmt().specificProviderOptionsFor(configWithoutOptions)).toEqual({
        temperature: 0,
      })
    })

    it("holds the options of the call over the model's defaults", () => {
      expect(
        new TestModelMgmt().specificProviderOptionsFor({
          ...mockConfig,
          modelOptions: { temperature: 0.4 },
        }),
      ).toEqual({ temperature: 0.4 })
    })

    it("merges the options of the call into the defaults, and drops what the model does not take", () => {
      const specificOptions = new TestModelMgmtWithoutTemperature().specificProviderOptionsFor({
        ...mockConfig,
        modelOptions: { temperature: 0.4, providerOptions: { vertex: { thinkingBudget: 512 } } },
      })

      expect(specificOptions).toEqual({
        providerOptions: { vertex: { thinkingBudget: 512, includeThoughts: true } },
      })
      expect(specificOptions).not.toHaveProperty("temperature")
    })

    it("falls back to the model's defaults when the options of the call do not fit", () => {
      expect(
        new TestModelMgmt().specificProviderOptionsFor({
          ...mockConfig,
          modelOptions: { temperature: "hot" },
        }),
      ).toEqual({ temperature: 0 })
    })

    it("rejects call settings that do not fit the model's schema", () => {
      expect(() =>
        new TestModelMgmtWithInvalidConfig().specificProviderOptionsFor(mockConfig),
      ).toThrow()
    })

    it("rejects a model the provider does not serve", () => {
      expect(() =>
        new TestModelMgmt().specificProviderOptionsFor({ ...mockConfig, model: "unknown-model" }),
      ).toThrow()
    })
  })

  describe("structured output hooks", () => {
    const modelMgmt = new TestModelMgmt()

    it("keeps the message as is by default", () => {
      const message: LLMChatMessage = { role: "user", content: "Give it a title." }
      expect(modelMgmt.structuredOutputMessageFor(message)).toBe(message)
    })

    it("reads the output the AI SDK parsed by default", () => {
      expect(
        modelMgmt.readStructuredOutputFor({ text: "ignored", output: { title: "Pricing" } }),
      ).toEqual({ title: "Pricing" })
    })
  })

  describe("parseStructuredOutputText", () => {
    const modelMgmt = new TestModelMgmt()

    it("parses a bare JSON object", () => {
      expect(modelMgmt.parseStructuredOutputTextFor('{"title":"Pricing"}')).toEqual({
        title: "Pricing",
      })
    })

    it("parses an object wrapped in a code fence", () => {
      expect(modelMgmt.parseStructuredOutputTextFor('```json\n{"title":"Pricing"}\n```')).toEqual({
        title: "Pricing",
      })
    })

    it("parses an object surrounded by a sentence", () => {
      expect(
        modelMgmt.parseStructuredOutputTextFor('Here is the result: {"title":"Pricing"} Done.'),
      ).toEqual({ title: "Pricing" })
    })

    it("throws a readable error when the text has no object", () => {
      expect(() => modelMgmt.parseStructuredOutputTextFor("I cannot answer that.")).toThrow(
        "Structured output is not a JSON object: I cannot answer that.",
      )
    })

    it("throws a readable error when the object is not valid JSON", () => {
      expect(() => modelMgmt.parseStructuredOutputTextFor("{title: Pricing}")).toThrow(
        "Structured output is not valid JSON",
      )
    })
  })

  describe("getLanguageModelWithRawCapture", () => {
    const LEAKED_CALL_TEXT = "Done.\n\n<call:default_api:notify_operator{severity:high}/>"
    const usage = {
      inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
      outputTokens: { total: 0, text: 0, reasoning: undefined },
    }
    const callOptions = {
      prompt: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
    } as LanguageModelV3CallOptions

    let span: { setAttribute: jest.Mock }

    beforeEach(() => {
      span = { setAttribute: jest.fn() }
      jest.spyOn(trace, "getActiveSpan").mockReturnValue(span as unknown as Span)
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    const attribute = (name: string) =>
      span.setAttribute.mock.calls.find(([attributeName]) => attributeName === name)?.[1]

    const generateModel = (content: LanguageModelV3Content[]) =>
      new MockLanguageModelV3({
        doGenerate: async (): Promise<LanguageModelV3GenerateResult> => ({
          content,
          finishReason: { unified: "stop", raw: undefined },
          usage,
          warnings: [],
          request: { body: '{"messages":[]}' },
          response: {
            id: "response-1",
            timestamp: new Date(0),
            modelId: "mock",
            body: { id: "raw-1" },
          },
        }),
      })

    const streamModel = (chunks: LanguageModelV3StreamPart[]) =>
      new MockLanguageModelV3({
        doStream: async () => ({
          stream: simulateReadableStream({ chunks }),
          request: { body: '{"messages":[]}' },
        }),
      })

    const textChunks = (text: string, size = 7): LanguageModelV3StreamPart[] => {
      const deltas: LanguageModelV3StreamPart[] = []
      for (let index = 0; index < text.length; index += size) {
        deltas.push({ type: "text-delta", id: "text-1", delta: text.slice(index, index + size) })
      }
      return [
        { type: "text-start", id: "text-1" },
        ...deltas,
        { type: "text-end", id: "text-1" },
        { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage },
      ]
    }

    const collect = async (model: LanguageModelV3) => {
      const { stream } = await model.doStream(callOptions)
      const streamParts: LanguageModelV3StreamPart[] = []
      const reader = stream.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) return streamParts
        streamParts.push(value)
      }
    }

    const streamedText = (streamParts: LanguageModelV3StreamPart[]) =>
      streamParts.map((part) => (part.type === "text-delta" ? part.delta : "")).join("")

    describe("generate", () => {
      it("cleans the text the model wrote and keeps the other parts", async () => {
        const toolCall: LanguageModelV3Content = {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "lookup_knowledge_base",
          input: "{}",
        }
        const model = new TestModelMgmt(
          generateModel([
            {
              type: "text",
              text: "<|channel>thought Plan the answer<channel|>Our plans start at 10.",
            },
            toolCall,
          ]),
        ).rawCaptureModelFor()

        const result = await model.doGenerate(callOptions)

        expect(result.content).toEqual([{ type: "text", text: "Our plans start at 10." }, toolCall])
      })

      it("records the raw request, the raw response and the cleaned text on the span", async () => {
        const model = new TestModelMgmt(
          generateModel([{ type: "text", text: "<|channel>thought Plan<channel|>Hello" }]),
        ).rawCaptureModelFor()

        await model.doGenerate(callOptions)

        expect(attribute(RAW_LLM_REQUEST_ATTR)).toBe('{"messages":[]}')
        expect(attribute(RAW_LLM_RESPONSE_ATTR)).toBe('{"id":"raw-1"}')
        expect(attribute(RAW_LLM_RESPONSE_STRIPPED_ATTR)).toBe("Hello")
      })

      it("records no cleaned text when there was nothing to clean", async () => {
        const model = new TestModelMgmt(
          generateModel([{ type: "text", text: "Hello" }]),
        ).rawCaptureModelFor()

        await model.doGenerate(callOptions)

        expect(attribute(RAW_LLM_RESPONSE_STRIPPED_ATTR)).toBeUndefined()
      })

      it("collects the tool calls the model verbalized in its text", async () => {
        const leakedToolCalls: LeakedToolCall[] = []
        const model = new TestModelMgmt(
          generateModel([{ type: "text", text: LEAKED_CALL_TEXT }]),
        ).rawCaptureModelFor(leakedToolCalls)

        const result = await model.doGenerate(callOptions)

        expect(leakedToolCalls.map((leakedCall) => leakedCall.name)).toEqual(["notify_operator"])
        expect(JSON.stringify(result.content)).not.toContain("<call:")
      })

      it("returns the cleaned result even when the span cannot be written", async () => {
        span.setAttribute.mockImplementation(() => {
          throw new Error("exporter down")
        })
        const model = new TestModelMgmt(
          generateModel([{ type: "text", text: "<|channel>thought Plan<channel|>Hello" }]),
        ).rawCaptureModelFor()

        const result = await model.doGenerate(callOptions)

        expect(result.content).toEqual([{ type: "text", text: "Hello" }])
      })
    })

    describe("stream", () => {
      const LONG_ANSWER =
        "Our plans start at 10 euros a month, with a yearly discount for teams of five or more. "

      it("cleans a verbalized tool call split across many deltas", async () => {
        const model = new TestModelMgmt(
          streamModel(textChunks(`${LONG_ANSWER}${LEAKED_CALL_TEXT}`)),
        ).rawCaptureModelFor()

        const text = streamedText(await collect(model))

        expect(text).toContain("Our plans start at 10 euros a month")
        expect(text).not.toContain("<call:")
        expect(text).not.toContain("notify_operator")
      })

      it("records the request, the grouped response and the cleaned text, and collects leaked calls", async () => {
        const leakedToolCalls: LeakedToolCall[] = []
        const model = new TestModelMgmt(
          streamModel(textChunks(`${LONG_ANSWER}${LEAKED_CALL_TEXT}`)),
        ).rawCaptureModelFor(leakedToolCalls)

        await collect(model)

        expect(attribute(RAW_LLM_REQUEST_ATTR)).toBe('{"messages":[]}')
        expect(JSON.parse(attribute(RAW_LLM_RESPONSE_ATTR))).toEqual([
          {
            type: "text-stream-collapsed",
            id: "text-1",
            text: `${LONG_ANSWER}${LEAKED_CALL_TEXT}`,
          },
          { type: "finish", finishReason: { unified: "stop" }, usage },
        ])
        expect(attribute(RAW_LLM_RESPONSE_STRIPPED_ATTR)).not.toContain("<call:")
        expect(leakedToolCalls.map((leakedCall) => leakedCall.name)).toEqual(["notify_operator"])
      })

      it("cleans deltas that arrive without a text-start", async () => {
        const chunks = textChunks(`${LONG_ANSWER}${LEAKED_CALL_TEXT}`).filter(
          (part) => part.type !== "text-start",
        )
        const model = new TestModelMgmt(streamModel(chunks)).rawCaptureModelFor()

        const streamParts = await collect(model)
        const text = streamedText(streamParts)

        expect(text).toContain("Our plans start at 10 euros a month")
        expect(text).not.toContain("<call:")
        expect(
          streamParts
            .filter((part) => part.type === "text-delta")
            .every((part) => part.type === "text-delta" && part.id === "text-1"),
        ).toBe(true)
      })

      it("releases the text held back when the stream ends without a text-end", async () => {
        const chunks = textChunks(`${LONG_ANSWER}Thanks.`).filter(
          (part) => part.type !== "text-start" && part.type !== "text-end",
        )
        const model = new TestModelMgmt(streamModel(chunks)).rawCaptureModelFor()

        const text = streamedText(await collect(model))

        expect(text).toBe(`${LONG_ANSWER}Thanks.`)
      })

      it("emits a tool call the provider dropped for malformed arguments", async () => {
        const model = new TestModelMgmt(
          streamModel([
            { type: "tool-input-start", id: "call-1", toolName: "record_answer" },
            { type: "tool-input-delta", id: "call-1", delta: '{"answer": "Yes"Yes"}' },
            { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage },
          ]),
        ).rawCaptureModelFor()

        const streamParts = await collect(model)

        expect(streamParts.map((part) => part.type)).toEqual([
          "tool-input-start",
          "tool-input-delta",
          "tool-input-end",
          "tool-call",
          "finish",
        ])
        expect(attribute("llm.tool_call.emitted_from_unfinished_input")).toBe("record_answer")
      })
    })
  })
})
