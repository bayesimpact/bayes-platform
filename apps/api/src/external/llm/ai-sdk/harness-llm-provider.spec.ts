import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3GenerateResult,
  LanguageModelV3StreamPart,
} from "@ai-sdk/provider"
import { AgentModel, AgentProvider } from "@bayes-platform/api-contracts"
import { Test } from "@nestjs/testing"
import { trace } from "@opentelemetry/api"
import {
  InMemorySpanExporter,
  type ReadableSpan,
  SimpleSpanProcessor,
  type TimedEvent,
} from "@opentelemetry/sdk-trace-base"
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node"
import { z } from "zod"
import type {
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
  LLMServiceTier,
  SpecificProviderOptions,
} from "@/common/interfaces/llm-provider.interface"
import { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import {
  bareBodyTimeoutError,
  connectTimeoutError,
  invalidArgumentError,
  rateLimitError,
} from "@/external/llm/ai-sdk/llm-errors.fixtures"
import { defineModelOptions, type ModelProfile } from "@/external/llm/ai-sdk/model-profile"
import { AISDKMockProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-mock.provider"
import {
  assistantMessage,
  defineTool,
  messageText,
  systemMessage,
  userMessage,
} from "@/external/llm/harness"

const usage = {
  inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: undefined },
}

function textParts(text: string): LanguageModelV3StreamPart[] {
  return [
    { type: "text-start", id: "text-1" },
    { type: "text-delta", id: "text-1", delta: text },
    { type: "text-end", id: "text-1" },
  ]
}

function finish(unified: "stop" | "tool-calls"): LanguageModelV3StreamPart {
  return { type: "finish", finishReason: { unified, raw: undefined }, usage }
}

function streamOf(parts: LanguageModelV3StreamPart[]): ReadableStream<LanguageModelV3StreamPart> {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      controller.close()
    },
  })
}

/** A hand-written model that records the options of every call. */
type RecordingModel = LanguageModelV3 & {
  streamCalls: LanguageModelV3CallOptions[]
  generateCalls: LanguageModelV3CallOptions[]
}

/**
 * Streams one step per call, in order, and answers each generation with the
 * next text of `generated` (the last one repeats).
 */
function recordingModel({
  steps = [],
  generated = ["{}"],
}: {
  steps?: LanguageModelV3StreamPart[][]
  generated?: Array<string | Error>
} = {}): RecordingModel {
  const streamCalls: LanguageModelV3CallOptions[] = []
  const generateCalls: LanguageModelV3CallOptions[] = []
  return {
    specificationVersion: "v3",
    provider: "test-provider",
    modelId: "test-model",
    supportedUrls: {},
    streamCalls,
    generateCalls,
    doStream: async (options) => {
      const parts = steps[streamCalls.length] ?? [...textParts(""), finish("stop")]
      streamCalls.push(options)
      return { stream: streamOf(parts) }
    },
    doGenerate: async (options): Promise<LanguageModelV3GenerateResult> => {
      const answer = generated[Math.min(generateCalls.length, generated.length - 1)] ?? "{}"
      generateCalls.push(options)
      if (answer instanceof Error) throw answer
      return {
        content: [{ type: "text", text: answer }],
        finishReason: { unified: "stop", raw: undefined },
        usage,
        warnings: [],
      }
    },
  }
}

/** A profile serving the `_Mock` model on `model`, which records the calls it builds a model for. */
function testProfile(
  model: LanguageModelV3,
  overrides: Partial<ModelProfile<AgentProvider._Mock>> = {},
): ModelProfile<AgentProvider._Mock> & {
  modelCalls: Array<{ callOrigin: CallOrigin; callContext: LLMCallContext }>
} {
  const modelCalls: Array<{ callOrigin: CallOrigin; callContext: LLMCallContext }> = []
  return {
    agentProvider: AgentProvider._Mock,
    models: {
      [AgentModel._Mock]: {
        options: defineModelOptions(z.object({ temperature: z.number() }), { temperature: 0 }),
        infos: {},
      },
    },
    languageModel: ({ callOrigin, callContext }) => {
      modelCalls.push({ callOrigin, callContext })
      return model
    },
    modelCalls,
    ...overrides,
  }
}

const callContext: LLMCallContext = {
  traceId: "trace-id",
  agentSessionId: "agent-session-id",
  currentTurn: 2,
  organizationId: "organization-id",
  projectId: "project-id",
  agentId: "agent-id",
  revision: 1,
}

const mockConfig: LLMConfig = {
  model: AgentModel._Mock,
  modelOptions: { temperature: 0.2 },
  systemPrompt: "You are a helpful assistant.",
  serviceTier: undefined,
}

async function collect(
  provider: Pick<HarnessLlmProvider, "streamChatResponse">,
  messages: LLMChatMessage[],
  config: LLMConfig = mockConfig,
): Promise<string> {
  let text = ""
  for await (const chunk of provider.streamChatResponse({
    additionalMetadata: {},
    messages,
    config,
    callContext,
  })) {
    text += chunk
  }
  return text
}

const exporter = new InMemorySpanExporter()
const tracerProvider = new NodeTracerProvider({
  spanProcessors: [new SimpleSpanProcessor(exporter)],
})

beforeAll(() => {
  // Registers the async context manager too: without it no span is ever active.
  tracerProvider.register()
})

beforeEach(() => exporter.reset())

afterAll(async () => {
  await tracerProvider.shutdown()
})

const spansNamed = (name: string): ReadableSpan[] =>
  exporter.getFinishedSpans().filter((span) => span.name === name)

describe("HarnessLlmProvider", () => {
  describe("streamChatResponse", () => {
    it("streams the text the model writes", async () => {
      const model = recordingModel({
        steps: [[...textParts("Hello, how can I help?"), finish("stop")]],
      })
      const provider = new HarnessLlmProvider(testProfile(model))

      const text = await collect(provider, [userMessage("Hi")])

      expect(text).toBe("Hello, how can I help?")
    })

    it("sends the system message of the conversation first, then the other messages", async () => {
      const model = recordingModel({
        steps: [[...textParts("Our plans start at 10 euros."), finish("stop")]],
      })
      const provider = new HarnessLlmProvider(testProfile(model))

      await collect(provider, [
        systemMessage("You answer pricing questions."),
        userMessage("Hello"),
        assistantMessage("Hi"),
        userMessage("What does it cost?"),
      ])

      const prompt = model.streamCalls[0]?.prompt
      expect(prompt?.map((message) => message.role)).toEqual([
        "system",
        "user",
        "assistant",
        "user",
      ])
      expect(prompt?.[0]).toEqual({ role: "system", content: "You answer pricing questions." })
    })

    it("falls back on the system prompt of the config", async () => {
      const model = recordingModel()
      const provider = new HarnessLlmProvider(testProfile(model))

      await collect(provider, [userMessage("Hello")])

      expect(model.streamCalls[0]?.prompt[0]).toEqual({
        role: "system",
        content: "You are a helpful assistant.",
      })
      expect(model.streamCalls[0]?.temperature).toBe(0.2)
    })

    it("applies the profile's system prompt and call options", async () => {
      const model = recordingModel()
      const provider = new HarnessLlmProvider(
        testProfile(model, {
          adaptSystemPrompt: ({ systemPrompt }) => `${systemPrompt} Answer briefly.`,
          completeCallOptions: () => ({ providerOptions: { vertex: { thinkingBudget: 0 } } }),
        }),
      )

      await collect(provider, [userMessage("Hello")])

      expect(model.streamCalls[0]?.prompt[0]).toEqual({
        role: "system",
        content: "You are a helpful assistant. Answer briefly.",
      })
      expect(model.streamCalls[0]?.temperature).toBeUndefined()
      expect(model.streamCalls[0]?.providerOptions).toEqual({ vertex: { thinkingBudget: 0 } })
    })

    it("builds the model for the call origin and the agent, with or without tools", async () => {
      const withoutTools = recordingModel()
      const profileWithoutTools = testProfile(withoutTools)
      await collect(new HarnessLlmProvider(profileWithoutTools), [userMessage("Hello")])
      const profileWithTools = testProfile(recordingModel())
      await collect(new HarnessLlmProvider(profileWithTools), [userMessage("Hello")], {
        ...mockConfig,
        tools: [
          defineTool({
            name: "lookup",
            description: "lookup",
            inputSchema: z.object({}),
            execute: async () => ({}),
          }),
        ],
      })

      expect(profileWithoutTools.modelCalls[0]).toMatchObject({
        callOrigin: CallOrigin.streamChatResponse,
        callContext: { agentId: "agent-id" },
      })
      expect(profileWithTools.modelCalls[0]?.callOrigin).toBe(
        CallOrigin.streamChatResponse_withTools,
      )
      // Nothing about the call travels in the provider options.
      expect(withoutTools.streamCalls[0]?.providerOptions?.custom).toBeUndefined()
    })

    it("asks for strict tools only when the profile enforces them", async () => {
      const lenient = recordingModel()
      const strict = recordingModel()
      const config = {
        ...mockConfig,
        tools: [
          defineTool({
            name: "lookup",
            description: "lookup",
            inputSchema: z.object({}),
            execute: async () => "found",
          }),
        ],
      }

      await collect(new HarnessLlmProvider(testProfile(lenient)), [userMessage("Hi")], config)
      await collect(
        new HarnessLlmProvider(testProfile(strict, { strictTools: true })),
        [userMessage("Hi")],
        config,
      )

      const strictFlag = (model: RecordingModel) =>
        model.streamCalls[0]?.tools?.map((declaredTool) =>
          declaredTool.type === "function" ? declaredTool.strict : undefined,
        )
      expect(strictFlag(lenient)).toEqual([undefined])
      expect(strictFlag(strict)).toEqual([true])
    })

    it("recovers a verbalized tool call once, even when the recovery answer leaks it again", async () => {
      const LEAKED_CALL = "<call:default_api:notify_operator{severity:high}/>"
      const execute = jest.fn().mockResolvedValue("notified")
      // The recovery's structured output: valid arguments, followed by the
      // same verbalized call. Fed back into the list the recovery walks
      // through, it would be recovered again and again: past the first
      // generation the model fails, so such a regression fails this test
      // instead of hanging the suite.
      const model = recordingModel({
        steps: [[...textParts(`Your request is noted. ${LEAKED_CALL}`), finish("stop")]],
        generated: [
          `{"severity":"high"} ${LEAKED_CALL}`,
          new Error("recovered the same call again and again"),
        ],
      })
      const provider = new HarnessLlmProvider(testProfile(model))

      const text = await collect(provider, [userMessage("Escalate this.")], {
        ...mockConfig,
        tools: [
          defineTool({
            name: "notify_operator",
            description: "notify_operator",
            inputSchema: z.object({ severity: z.string() }),
            execute,
          }),
        ],
      })

      expect(model.streamCalls).toHaveLength(1)
      expect(text).not.toContain("<call:")
      expect(model.generateCalls).toHaveLength(1)
      expect(execute).toHaveBeenCalledTimes(1)
      expect(execute).toHaveBeenCalledWith({ severity: "high" }, expect.anything())
    })

    it("drops the text the model repeats after a tool result", async () => {
      const execute = jest.fn().mockResolvedValue("ok")
      const model = recordingModel({
        steps: [
          [
            ...textParts("All set."),
            { type: "tool-call", toolCallId: "call-1", toolName: "record", input: "{}" },
            finish("tool-calls"),
          ],
          [...textParts("All set."), finish("stop")],
        ],
      })
      const provider = new HarnessLlmProvider(testProfile(model))

      const text = await collect(provider, [userMessage("Save it")], {
        ...mockConfig,
        tools: [
          defineTool({ name: "record", description: "record", inputSchema: z.object({}), execute }),
        ],
      })

      expect(execute).toHaveBeenCalledTimes(1)
      expect(model.streamCalls).toHaveLength(2)
      expect(text).toBe("All set.")
    })

    it("rejects when the stream reports an error", async () => {
      const model = recordingModel({
        steps: [[{ type: "error", error: new Error("provider unavailable") }]],
      })
      const provider = new HarnessLlmProvider(testProfile(model))

      await expect(collect(provider, [userMessage("Hello")])).rejects.toThrow(
        "provider unavailable",
      )
    })

    it("rejects a conversation without user or assistant messages", async () => {
      const model = recordingModel()
      const provider = new HarnessLlmProvider(testProfile(model))

      await expect(collect(provider, [systemMessage("System only")])).rejects.toThrow(
        "no valid messages provided",
      )
      expect(model.streamCalls).toHaveLength(0)
    })

    it("rejects a model the profile does not serve", async () => {
      const model = recordingModel()
      const provider = new HarnessLlmProvider(testProfile(model))

      await expect(
        collect(provider, [userMessage("Hello")], {
          ...mockConfig,
          model: AgentModel.Gemini25Flash,
        } as LLMConfig),
      ).rejects.toThrow("invalid association")
      expect(model.streamCalls).toHaveLength(0)
    })

    it("builds the model with the config the profile resolved", async () => {
      const model = recordingModel()
      const provider = new HarnessLlmProvider(
        testProfile(model, {
          resolveConfig: async ({ config }) => ({ ...config, modelOptions: { temperature: 0.7 } }),
        }),
      )

      await collect(provider, [userMessage("Hello")])

      expect(model.streamCalls[0]?.temperature).toBe(0.7)
    })
  })

  describe("generateText", () => {
    it("returns the generated text, with the system prompt and the call options", async () => {
      const model = recordingModel({ generated: ["A short summary."] })
      const profile = testProfile(model)
      const provider = new HarnessLlmProvider(profile)

      const text = await provider.generateText({
        additionalMetadata: {},
        prompt: "Summarize this.",
        config: mockConfig,
        callContext,
      })

      expect(text).toBe("A short summary.")
      const call = model.generateCalls[0]
      expect(call?.prompt[0]).toEqual({ role: "system", content: "You are a helpful assistant." })
      expect(call?.temperature).toBe(0.2)
      expect(profile.modelCalls[0]?.callOrigin).toBe(CallOrigin.generateText)
    })

    it("rejects a model the profile does not serve", async () => {
      const model = recordingModel()
      const provider = new HarnessLlmProvider(testProfile(model))

      await expect(
        provider.generateText({
          additionalMetadata: {},
          prompt: "Summarize this.",
          config: { ...mockConfig, model: AgentModel.Gemini25Flash } as LLMConfig,
          callContext,
        }),
      ).rejects.toThrow("invalid association")
      expect(model.generateCalls).toHaveLength(0)
    })
  })

  describe("generateStructuredOutput", () => {
    const schema = {
      type: "object",
      properties: { title: { type: "string" } },
      required: ["title"],
    }

    it("returns the object the model generated for the schema", async () => {
      const model = recordingModel({ generated: ['{"title":"Pricing"}'] })
      const profile = testProfile(model)
      const provider = new HarnessLlmProvider(profile)

      const output = await provider.generateStructuredOutput({
        additionalMetadata: {},
        message: userMessage("Give it a title."),
        schema,
        config: mockConfig,
        callContext,
      })

      expect(output).toEqual({ title: "Pricing" })
      expect(model.generateCalls[0]?.responseFormat).toMatchObject({ type: "json", schema })
      expect(profile.modelCalls[0]?.callOrigin).toBe(CallOrigin.generateStructuredOutput)
    })

    it("rejects a system message", async () => {
      const provider = new HarnessLlmProvider(testProfile(recordingModel()))

      await expect(
        provider.generateStructuredOutput({
          additionalMetadata: {},
          message: systemMessage("System only"),
          schema,
          config: mockConfig,
          callContext,
        }),
      ).rejects.toThrow("no valid messages provided")
    })

    it("lets the profile adapt the message before the call", async () => {
      const model = recordingModel({ generated: ['{"title":"Pricing"}'] })
      const provider = new HarnessLlmProvider(
        testProfile(model, {
          adaptStructuredOutputMessage: ({ message }) =>
            userMessage(`${messageText(message)} Answer in English.`),
        }),
      )

      await provider.generateStructuredOutput({
        additionalMetadata: {},
        message: userMessage("Give it a title."),
        schema,
        config: mockConfig,
        callContext,
      })

      expect(JSON.stringify(model.generateCalls[0]?.prompt)).toContain(
        "Give it a title. Answer in English.",
      )
    })
  })

  describe("modelOptionsFor", () => {
    const provider = new HarnessLlmProvider(testProfile(recordingModel()))

    /** A model that takes no temperature, and options of its own. */
    const providerWithoutTemperature = new HarnessLlmProvider(
      testProfile(recordingModel(), {
        models: {
          [AgentModel._Mock]: {
            options: defineModelOptions(
              z.object({
                providerOptions: z.object({
                  vertex: z.object({ thinkingBudget: z.number(), includeThoughts: z.boolean() }),
                }),
              }),
              { providerOptions: { vertex: { thinkingBudget: 0, includeThoughts: true } } },
            ),
            infos: {},
          },
        },
      }),
    )

    it("holds the model's default options when the call sets none", () => {
      const { modelOptions: _modelOptions, ...configWithoutOptions } = mockConfig

      expect(provider.modelOptionsFor(configWithoutOptions)).toEqual({ temperature: 0 })
    })

    it("holds the options of the call over the model's defaults", () => {
      expect(
        provider.modelOptionsFor({ ...mockConfig, modelOptions: { temperature: 0.4 } }),
      ).toEqual({ temperature: 0.4 })
    })

    it("merges the options of the call into the defaults, and drops what the model does not take", () => {
      const options = providerWithoutTemperature.modelOptionsFor({
        ...mockConfig,
        modelOptions: { temperature: 0.4, providerOptions: { vertex: { thinkingBudget: 512 } } },
      })

      expect(options).toEqual({
        providerOptions: { vertex: { thinkingBudget: 512, includeThoughts: true } },
      })
      expect(options).not.toHaveProperty("temperature")
    })

    it("falls back to the model's defaults when the options of the call do not fit", () => {
      expect(
        provider.modelOptionsFor({ ...mockConfig, modelOptions: { temperature: "hot" } }),
      ).toEqual({ temperature: 0 })
    })

    it("rejects call settings that do not fit the model's schema", () => {
      const providerWithInvalidSettings = new HarnessLlmProvider(
        testProfile(recordingModel(), {
          applyCallSettings: () => ({ temperature: "hot" }) as unknown as SpecificProviderOptions,
        }),
      )

      expect(() => providerWithInvalidSettings.modelOptionsFor(mockConfig)).toThrow()
    })

    it("rejects a model the profile does not serve", () => {
      expect(() => provider.modelOptionsFor({ ...mockConfig, model: "unknown-model" })).toThrow()
    })
  })

  describe("telemetry", () => {
    const metadataOf = (span: ReadableSpan | undefined) =>
      Object.fromEntries(
        Object.entries(span?.attributes ?? {})
          .filter(([key]) => key.startsWith("ai.telemetry.metadata."))
          .map(([key, value]) => [key.replace("ai.telemetry.metadata.", ""), value]),
      )

    it("names a streamed turn by its rank and records the last user message", async () => {
      const provider = new HarnessLlmProvider(testProfile(recordingModel()))

      await collect(provider, [
        systemMessage("You are a helpful assistant."),
        userMessage("Hello"),
        assistantMessage("Hi"),
        userMessage("Summarize this file\nin three bullets", [
          {
            type: "file",
            data: new Uint8Array(Buffer.from("hello")),
            mediaType: "application/pdf",
          },
        ]),
      ])

      const [turnSpan] = spansNamed("ai.streamText")
      expect(turnSpan?.attributes["ai.telemetry.functionId"]).toBe(
        "LLMProvider.streamChatResponse [2 turn(s)]",
      )
      expect(metadataOf(turnSpan).userMessage).toBe("Summarize this file\nin three bullets\n[file]")
    })

    it("keeps the call context keys, flattens the nested metadata and adds the schema and tools", async () => {
      const provider = new HarnessLlmProvider(
        testProfile(recordingModel({ generated: ['{"title":"Pricing"}'] }), {
          modelMetadata: () => ({ thinkingLevel: "LOW" }),
        }),
      )
      const tools = [
        defineTool({
          name: "lookup",
          description: "Looks up a topic",
          inputSchema: z.object({ topic: z.string() }),
          execute: async () => ({}),
        }),
      ]
      const schema = { type: "object", properties: { title: { type: "string" } } }

      await provider.generateStructuredOutput({
        additionalMetadata: { agent: { type: "Helpful Assistant" } },
        message: userMessage("Give it a title."),
        schema,
        config: { ...mockConfig, tools },
        callContext: {
          ...callContext,
          parentSessionId: "parent-session-id",
          spanLabel: "classification",
        },
      })

      const [generationSpan] = spansNamed("ai.generateText")
      expect(generationSpan?.attributes["ai.telemetry.functionId"]).toBe(
        "LLMProvider.generateStructuredOutput",
      )
      expect(metadataOf(generationSpan)).toEqual({
        sessionId: "trace-id",
        agentSessionId: "agent-session-id",
        parentSessionId: "parent-session-id",
        userId: "o:organization-id / p:project-id",
        "agent.type": "Helpful Assistant",
        "provider.name": AgentProvider._Mock,
        "model.name": AgentModel._Mock,
        "model.thinking.level": "LOW",
        currentTurn: 2,
        outputSchema: JSON.stringify(schema),
        availableTools: JSON.stringify(tools),
        spanLabel: "classification",
      })
    })

    it("leaves out the fields that are not set", async () => {
      const provider = new HarnessLlmProvider(testProfile(recordingModel({ generated: ["Hi"] })))

      await provider.generateText({
        additionalMetadata: {},
        prompt: "Hi",
        config: mockConfig,
        callContext,
      })

      expect(metadataOf(spansNamed("ai.generateText")[0])).toEqual({
        sessionId: "trace-id",
        agentSessionId: "agent-session-id",
        userId: "o:organization-id / p:project-id",
        "provider.name": AgentProvider._Mock,
        "model.name": AgentModel._Mock,
        currentTurn: 2,
      })
    })
  })

  describe("retries on specific errors, through the mock provider", () => {
    const AGENT_ID = "agent-1"
    const provider = new AISDKMockProvider()
    /** The waits of the retry policy, in milliseconds, run at once. */
    let waits: number[]

    beforeEach(() => {
      provider.resetMock()
      waits = []
      jest.spyOn(globalThis, "setTimeout").mockImplementation(((
        callback: () => void,
        delay?: number,
      ) => {
        // Zero delays are other code yielding a tick, not a retry wait.
        if (delay) waits.push(delay)
        callback()
        return 0
      }) as unknown as typeof setTimeout)
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    const buildConfig = ({
      nbRetriesOnSpecificErrors = 2,
      serviceTier,
      fallbackToStandardTier = false,
      forceNoRetry,
    }: {
      nbRetriesOnSpecificErrors?: number
      serviceTier?: LLMServiceTier
      fallbackToStandardTier?: boolean
      forceNoRetry?: boolean
    } = {}): LLMConfig =>
      ({
        model: AgentModel._Mock,
        serviceTier,
        nbRetriesOnSpecificErrors,
        fallbackToStandardTier,
        forceNoRetry,
      }) as LLMConfig

    /** The retry events go on the active span: every call runs inside one. */
    const generateTextInSpan = (config: LLMConfig): Promise<string> =>
      trace.getTracer("harness-llm-provider.spec").startActiveSpan("llm-call", async (span) => {
        try {
          return await provider.generateText({
            prompt: "ping",
            config,
            callContext: { ...callContext, agentId: AGENT_ID },
            additionalMetadata: {},
          })
        } finally {
          span.end()
        }
      })

    const tiersOfCalls = (): LLMServiceTier[] => provider.getCalls().map((call) => call.serviceTier)
    const eventsNamed = (name: string): TimedEvent[] =>
      (spansNamed("llm-call")[0]?.events ?? []).filter((event) => event.name === name)

    it("retries a connect timeout, waiting 2s to 10s, and returns the recovered answer", async () => {
      provider.addErrorTurns(AGENT_ID, 2, connectTimeoutError)
      provider.addTextTurn(AGENT_ID, "recovered")

      await expect(generateTextInSpan(buildConfig())).resolves.toBe("recovered")

      expect(provider.getCalls()).toHaveLength(3)
      expect(waits).toHaveLength(2)
      for (const wait of waits) {
        expect(wait).toBeGreaterThanOrEqual(2000)
        expect(wait).toBeLessThan(10000)
      }
      expect(eventsNamed("retry").map((event) => event.attributes?.["retry.reason"])).toEqual([
        "CONNECT_TIMEOUT",
        "CONNECT_TIMEOUT",
      ])
    })

    it("applies the same policy to generateStructuredOutput", async () => {
      provider.addErrorTurn(AGENT_ID, connectTimeoutError())
      provider.addObjectTurn(AGENT_ID, { answer: "recovered" })

      const result = await provider.generateStructuredOutput({
        message: userMessage("ping"),
        schema: {
          type: "object",
          properties: { answer: { type: "string" } },
          required: ["answer"],
        },
        config: buildConfig(),
        callContext: { ...callContext, agentId: AGENT_ID },
        additionalMetadata: {},
      })

      expect(result).toEqual({ answer: "recovered" })
      expect(provider.getCalls()).toHaveLength(2)
    })

    it("throws a 400 on the first attempt", async () => {
      provider.addErrorTurn(AGENT_ID, invalidArgumentError())
      provider.addTextTurn(AGENT_ID, "never reached")

      await expect(generateTextInSpan(buildConfig())).rejects.toThrow("Invalid argument")
      expect(provider.getCalls()).toHaveLength(1)
      expect(eventsNamed("retry")).toHaveLength(0)
    })

    it("leaves the default retries when the call asks for none", async () => {
      provider.addErrorTurn(AGENT_ID, bareBodyTimeoutError())
      provider.addTextTurn(AGENT_ID, "never reached")

      await expect(
        generateTextInSpan(buildConfig({ nbRetriesOnSpecificErrors: 0 })),
      ).rejects.toThrow()
      expect(provider.getCalls()).toHaveLength(1)
    })

    it("turns the default retries off with forceNoRetry", async () => {
      // Without it, the default policy would replay a 429 twice by itself.
      provider.addErrorTurns(AGENT_ID, 3, rateLimitError)
      provider.addTextTurn(AGENT_ID, "never reached")

      await expect(
        generateTextInSpan(buildConfig({ nbRetriesOnSpecificErrors: 0, forceNoRetry: true })),
      ).rejects.toThrow("Too Many Requests")
      expect(provider.getCalls()).toHaveLength(1)
    })

    it("falls back once to the standard tier once the flex retries are exhausted", async () => {
      provider.addErrorTurns(AGENT_ID, 4, rateLimitError)
      provider.addTextTurn(AGENT_ID, "never reached")

      await expect(
        generateTextInSpan(buildConfig({ serviceTier: "flex", fallbackToStandardTier: true })),
      ).rejects.toThrow("Too Many Requests")
      expect(tiersOfCalls()).toEqual(["flex", "flex", "flex", undefined])
      expect(eventsNamed("retry-info")[0]?.attributes?.["retry-info.message"]).toContain(
        "falling back to the standard tier",
      )
    })

    it("answers on the standard tier after a single flex attempt when the call asks for no retry", async () => {
      provider.addErrorTurn(AGENT_ID, rateLimitError())
      provider.addTextTurn(AGENT_ID, "answered on the standard tier")

      await expect(
        generateTextInSpan(
          buildConfig({
            serviceTier: "flex",
            fallbackToStandardTier: true,
            nbRetriesOnSpecificErrors: 0,
            forceNoRetry: true,
          }),
        ),
      ).resolves.toBe("answered on the standard tier")
      expect(tiersOfCalls()).toEqual(["flex", undefined])
    })

    it("throws without a standard-tier attempt when the fallback is off", async () => {
      provider.addErrorTurns(AGENT_ID, 3, rateLimitError)
      provider.addTextTurn(AGENT_ID, "never reached")

      await expect(
        generateTextInSpan(buildConfig({ serviceTier: "flex", fallbackToStandardTier: false })),
      ).rejects.toThrow("Too Many Requests")
      expect(tiersOfCalls()).toEqual(["flex", "flex", "flex"])
      expect(eventsNamed("retry-info")[0]?.attributes?.["retry-info.message"]).toContain(
        "no fallback to standard-tier set",
      )
    })
  })

  describe("tool call repair, through the mock provider", () => {
    describe("malformed tool call repair, through the mock provider", () => {
      /**
       * Gemma sometimes breaks the JSON of a long tool call (a quote too many).
       * The OpenAI chat provider then never emits the call: no tool result, no
       * error, an empty reply. The stream middleware emits the call with the raw
       * arguments, the repair regenerates them through structured output, and the
       * tool runs. When the repair fails, the model gets a tool error and answers.
       */
      const BROKEN_INPUT = '{"answer": "Non applicable"Non applicable", "note": "aucune"}'

      let provider: AISDKMockProvider

      beforeEach(async () => {
        const moduleRef = await Test.createTestingModule({
          providers: [AISDKMockProvider],
        }).compile()
        provider = moduleRef.get(AISDKMockProvider)
        provider.resetMock()
      })

      const callContext: LLMCallContext = {
        traceId: "trace-1",
        agentSessionId: "session-1",
        currentTurn: 1,
        organizationId: "org-1",
        agentId: "agent-1",
        revision: 1,
        projectId: "project-1",
      }

      const buildConfig = ({
        execute,
      }: {
        execute: (input: unknown) => Promise<unknown>
      }): LLMConfig =>
        ({
          model: AgentModel._Mock,
          temperature: 0,
          serviceTier: undefined,
          tools: [
            defineTool({
              name: "record_answer",
              description: "Record the user's answer.",
              inputSchema: z.object({ answer: z.string(), note: z.string() }),
              execute: async (input) => execute(input),
            }),
          ],
        }) as LLMConfig

      const streamAll = async (config: LLMConfig) => {
        let text = ""
        for await (const chunk of provider.streamChatResponse({
          additionalMetadata: {},
          messages: [userMessage("Non applicable.")],
          config,
          callContext,
        })) {
          text += chunk
        }
        return text
      }

      it("repairs the broken arguments through structured output and runs the tool", async () => {
        const execute = jest.fn().mockResolvedValue({ ok: true })
        // Generation 1: the broken call. Generation 2: the structured-output
        // repair. Generation 3: the answer after the tool result.
        provider.addMalformedToolCallTurn("agent-1", "record_answer", BROKEN_INPUT)
        provider.addObjectTurn("agent-1", { answer: "Non applicable", note: "aucune" })
        provider.addTextTurn("agent-1", "Noted, thank you.")

        const text = await streamAll(buildConfig({ execute }))

        expect(execute).toHaveBeenCalledTimes(1)
        expect(execute).toHaveBeenCalledWith({ answer: "Non applicable", note: "aucune" })
        expect(text).toBe("Noted, thank you.")
      })

      it("tells the model when the repair fails, so it can call again", async () => {
        const execute = jest.fn().mockResolvedValue({ ok: true })
        provider.addMalformedToolCallTurn("agent-1", "record_answer", BROKEN_INPUT)
        // The repair answers with something the schema rejects.
        provider.addObjectTurn("agent-1", { wrong: true })
        provider.addToolCallTurn("agent-1", "record_answer", { answer: "Non applicable", note: "" })
        provider.addTextTurn("agent-1", "Noted.")

        const text = await streamAll(buildConfig({ execute }))

        const calls = provider.getCalls().filter((call) => call.agentId === "agent-1")
        // The generation after the failed repair carries the tool error, not an empty turn.
        expect(calls.at(2)?.prompt).toContain("record_answer")
        expect(execute).toHaveBeenCalledTimes(1)
        expect(execute).toHaveBeenCalledWith({ answer: "Non applicable", note: "" })
        expect(text).toBe("Noted.")
      })
    })

    describe("leaked tool call recovery, through the mock provider", () => {
      /**
       * Gemini models (lite especially) sometimes verbalize a tool call as
       * pseudo-XML in the TEXT channel instead of emitting a functionCall part.
       * The tool then never runs, and the sanitizer hides the tag from the user —
       * so a tool with side effects fails silently. Recovery converts the leaked
       * tag into validated arguments through structured output, then executes.
       */
      const LEAKED_CALL_TEXT =
        "Voici votre réponse, votre demande est bien prise en compte.\n\n" +
        "<call:default_api:notify_operator{severity:high," +
        "summary:Escalation requested by the user.,reference:ABC-123}/>"

      let provider: AISDKMockProvider

      beforeEach(async () => {
        const moduleRef = await Test.createTestingModule({
          providers: [AISDKMockProvider],
        }).compile()
        provider = moduleRef.get(AISDKMockProvider)
        provider.resetMock()
      })

      const callContext: LLMCallContext = {
        traceId: "trace-1",
        agentSessionId: "session-1",
        currentTurn: 1,
        organizationId: "org-1",
        agentId: "agent-1",
        revision: 1,
        projectId: "project-1",
      }

      const buildConfig = ({
        execute,
      }: {
        execute: (input: unknown) => Promise<unknown>
      }): LLMConfig =>
        ({
          model: AgentModel._Mock,
          temperature: 0,
          serviceTier: undefined,
          tools: [
            defineTool({
              name: "notify_operator",
              description: "Notify a human operator about this conversation.",
              inputSchema: z.object({
                severity: z.enum(["low", "medium", "high"]),
                summary: z.string(),
                reference: z.string(),
              }),
              execute: async (input) => execute(input),
            }),
          ],
        }) as LLMConfig

      const streamAll = async (config: LLMConfig) => {
        let text = ""
        for await (const chunk of provider.streamChatResponse({
          additionalMetadata: {},
          messages: [userMessage("Je veux parler à quelqu'un.")],
          config,
          callContext,
        })) {
          text += chunk
        }
        return text
      }

      it("executes the tool the model verbalized in the text, with the leaked arguments", async () => {
        const execute = jest.fn().mockResolvedValue({ ok: true })
        // Generation 1: the answer carrying the leaked call. Generation 2: the
        // structured-output recovery, which the mock answers with valid input.
        provider.addTextTurn("agent-1", LEAKED_CALL_TEXT)
        provider.addObjectTurn("agent-1", {
          severity: "high",
          summary: "Escalation requested by the user.",
          reference: "ABC-123",
        })

        const text = await streamAll(buildConfig({ execute }))

        // The user never sees the leaked tag.
        expect(text).not.toContain("default_api")
        expect(text).toContain("bien prise en compte")
        // …and the tool actually ran, with the arguments the model intended.
        expect(execute).toHaveBeenCalledTimes(1)
        expect(execute).toHaveBeenCalledWith({
          severity: "high",
          summary: "Escalation requested by the user.",
          reference: "ABC-123",
        })
      })

      it("recovers the brace-terminated <function:> variant that has no closing angle bracket", async () => {
        const execute = jest.fn().mockResolvedValue({ ok: true })
        provider.addTextTurn(
          "agent-1",
          "Voici votre réponse, votre demande est bien prise en compte.\n\n" +
            "<function:default_api:notify_operator{severity:high," +
            "summary:Escalation requested by the user.,reference:ABC-123}",
        )
        provider.addObjectTurn("agent-1", {
          severity: "high",
          summary: "Escalation requested by the user.",
          reference: "ABC-123",
        })

        const text = await streamAll(buildConfig({ execute }))

        expect(text).not.toContain("default_api")
        expect(text).not.toContain("<function")
        expect(text).toContain("bien prise en compte")
        expect(execute).toHaveBeenCalledTimes(1)
        expect(execute).toHaveBeenCalledWith({
          severity: "high",
          summary: "Escalation requested by the user.",
          reference: "ABC-123",
        })
      })

      it("recovers the name-only variant", async () => {
        const execute = jest.fn().mockResolvedValue({ ok: true })
        provider.addTextTurn(
          "agent-1",
          "Voici votre réponse, votre demande est bien prise en compte.\n\n" +
            "notify_operator{severity:high," +
            "summary:Escalation requested by the user.,reference:ABC-123}",
        )
        provider.addObjectTurn("agent-1", {
          severity: "high",
          summary: "Escalation requested by the user.",
          reference: "ABC-123",
        })

        const text = await streamAll(buildConfig({ execute }))

        expect(text).not.toContain("notify_operator")
        expect(text).not.toContain("severity")
        expect(text).toContain("bien prise en compte")
        expect(execute).toHaveBeenCalledTimes(1)
        expect(execute).toHaveBeenCalledWith({
          severity: "high",
          summary: "Escalation requested by the user.",
          reference: "ABC-123",
        })
      })

      it("does not run recovery when no call leaked", async () => {
        const execute = jest.fn()
        provider.addTextTurn("agent-1", "Voici votre réponse, sans balise.")

        await streamAll(buildConfig({ execute }))

        expect(execute).not.toHaveBeenCalled()
      })
    })
  })
})
