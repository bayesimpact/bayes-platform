import type {
  LanguageModelV3,
  LanguageModelV3GenerateResult,
  LanguageModelV3StreamPart,
} from "@ai-sdk/provider"
import { AgentModel, AgentProvider } from "@bayes-platform/api-contracts"
import { z } from "zod"
import type {
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
} from "@/common/interfaces/llm-provider.interface"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import { defineModelOptions, type ModelProfile } from "@/external/llm/ai-sdk/model-profile"
import { defineTool, userMessage } from "@/external/llm/harness"
import type { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"

const meter = { recordUsage: jest.fn() }
const meterAsLlmUsageMeter = meter as unknown as LlmUsageMeter

const meteringUsage = {
  inputTokens: { total: 120, noCache: 95, cacheRead: 20, cacheWrite: 5 },
  outputTokens: { total: 80, text: 60, reasoning: 20 },
}

function textParts(text: string): LanguageModelV3StreamPart[] {
  return [
    { type: "text-start", id: "t-1" },
    { type: "text-delta", id: "t-1", delta: text },
    { type: "text-end", id: "t-1" },
  ]
}

function finish(unified: "stop" | "tool-calls"): LanguageModelV3StreamPart {
  return { type: "finish", finishReason: { unified, raw: undefined }, usage: meteringUsage }
}

function streamOf(parts: LanguageModelV3StreamPart[]): ReadableStream<LanguageModelV3StreamPart> {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      controller.close()
    },
  })
}

/** A model that streams one step per call, in order, and answers `generated` to a generation. */
function stepsModel(steps: LanguageModelV3StreamPart[][] = [], generated = "{}"): LanguageModelV3 {
  let streamCount = 0
  return {
    specificationVersion: "v3",
    provider: "test-provider",
    modelId: "test-model",
    supportedUrls: {},
    doStream: async () => {
      const parts = steps[streamCount] ?? [...textParts(""), finish("stop")]
      streamCount += 1
      return { stream: streamOf(parts) }
    },
    doGenerate: async (): Promise<LanguageModelV3GenerateResult> => ({
      content: [{ type: "text", text: generated }],
      finishReason: { unified: "stop", raw: undefined },
      usage: meteringUsage,
      warnings: [],
    }),
  }
}

function streamModel(): LanguageModelV3 {
  return stepsModel([[...textParts("Hi"), finish("stop")]])
}

function generateModel(text = "Hi"): LanguageModelV3 {
  return stepsModel([], text)
}

function profileOn(model: LanguageModelV3): ModelProfile<AgentProvider._Mock> {
  return {
    agentProvider: AgentProvider._Mock,
    models: {
      [AgentModel._Mock]: {
        options: defineModelOptions(z.object({ temperature: z.number() }), { temperature: 0 }),
        infos: {},
      },
    },
    languageModel: () => model,
  }
}

/** A provider with the meter wired in, so the boundary meters its calls. */
class MeteringTestProvider extends HarnessLlmProvider<AgentProvider._Mock> {
  constructor(model: LanguageModelV3) {
    super(profileOn(model), meterAsLlmUsageMeter)
  }
}

async function consume(provider: MeteringTestProvider, streamConfig: LLMConfig): Promise<void> {
  for await (const _ of provider.streamChatResponse({
    messages: [userMessage("Hi")],
    config: streamConfig,
    callContext,
    additionalMetadata: {},
  })) {
    // consume the stream
  }
}

const callContext: LLMCallContext = {
  traceId: "trace-id",
  agentSessionId: "agent-session-id",
  currentTurn: 1,
  organizationId: "organization-id",
  projectId: "project-id",
  agentId: "agent-id",
  revision: 1,
  agentMessageId: "agent-message-id",
}

const config: LLMConfig = {
  model: AgentModel._Mock,
  modelOptions: { temperature: 0 },
  systemPrompt: "You are a helpful assistant.",
  serviceTier: undefined,
}

describe("HarnessLlmProvider metering", () => {
  beforeEach(() => {
    meter.recordUsage.mockClear()
  })

  it("meters a streamed turn as an answer, with the message the turn writes to", async () => {
    const provider = new MeteringTestProvider(streamModel())
    for await (const _ of provider.streamChatResponse({
      messages: [userMessage("Hi")],
      config,
      callContext,
      additionalMetadata: {},
    })) {
      // consume the stream
    }

    expect(meter.recordUsage).toHaveBeenCalledTimes(1)
    expect(meter.recordUsage).toHaveBeenCalledWith({
      callContext,
      model: AgentModel._Mock,
      provider: AgentProvider._Mock,
      callKind: "answer",
      usage: expect.objectContaining({ inputTokens: 120, outputTokens: 80 }),
    })
  })

  it("meters a turn of several steps once, with the usage of all its steps", async () => {
    const execute = jest.fn().mockResolvedValue("ok")
    const provider = new MeteringTestProvider(
      stepsModel([
        [
          { type: "tool-call", toolCallId: "call-1", toolName: "record", input: "{}" },
          finish("tool-calls"),
        ],
        [...textParts("Saved."), finish("stop")],
      ]),
    )

    await consume(provider, {
      ...config,
      tools: [
        defineTool({ name: "record", description: "record", inputSchema: z.object({}), execute }),
      ],
    })

    expect(meter.recordUsage).toHaveBeenCalledTimes(1)
    expect(meter.recordUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        callKind: "answer",
        usage: expect.objectContaining({
          inputTokens: 240,
          outputTokens: 160,
          inputTokenDetails: { noCacheTokens: 190, cacheReadTokens: 40, cacheWriteTokens: 10 },
          outputTokenDetails: { textTokens: 120, reasoningTokens: 40 },
        }),
      }),
    )
  })

  it("meters the steps that ended when the turn fails", async () => {
    const execute = jest.fn().mockResolvedValue("ok")
    const provider = new MeteringTestProvider(
      stepsModel([
        [
          { type: "tool-call", toolCallId: "call-1", toolName: "record", input: "{}" },
          finish("tool-calls"),
        ],
        [{ type: "error", error: new Error("provider unavailable") }],
      ]),
    )

    await expect(
      consume(provider, {
        ...config,
        tools: [
          defineTool({ name: "record", description: "record", inputSchema: z.object({}), execute }),
        ],
      }),
    ).rejects.toThrow("provider unavailable")

    expect(meter.recordUsage).toHaveBeenCalledTimes(1)
    expect(meter.recordUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        callKind: "answer",
        usage: expect.objectContaining({ inputTokens: 120, outputTokens: 80 }),
      }),
    )
  })

  it("meters nothing when the turn fails before a step ends", async () => {
    const provider = new MeteringTestProvider(
      stepsModel([[{ type: "error", error: new Error("provider unavailable") }]]),
    )

    await expect(consume(provider, config)).rejects.toThrow("provider unavailable")

    expect(meter.recordUsage).not.toHaveBeenCalled()
  })

  it("meters nothing for a step that ends with no token count", async () => {
    const provider = new MeteringTestProvider(
      stepsModel([
        [
          ...textParts("Hi"),
          {
            type: "finish",
            finishReason: { unified: "stop", raw: undefined },
            usage: {
              inputTokens: {
                total: undefined,
                noCache: undefined,
                cacheRead: undefined,
                cacheWrite: undefined,
              },
              outputTokens: { total: undefined, text: undefined, reasoning: undefined },
            },
          },
        ],
      ]),
    )

    await consume(provider, config)

    expect(meter.recordUsage).not.toHaveBeenCalled()
  })

  it("meters the repair of a malformed tool call as an internal call", async () => {
    const execute = jest.fn().mockResolvedValue("ok")
    const provider = new MeteringTestProvider(
      stepsModel(
        [
          [
            {
              type: "tool-call",
              toolCallId: "call-1",
              toolName: "notify",
              input: '{"severity": "high"',
            },
            finish("tool-calls"),
          ],
          [...textParts("Done."), finish("stop")],
        ],
        '{"severity":"high"}',
      ),
    )

    await consume(provider, {
      ...config,
      tools: [
        defineTool({
          name: "notify",
          description: "notify",
          inputSchema: z.object({ severity: z.string() }),
          execute,
        }),
      ],
    })

    expect(execute).toHaveBeenCalledWith({ severity: "high" }, expect.anything())
    const callKinds = meter.recordUsage.mock.calls.map(([args]) => args.callKind)
    expect(callKinds).toEqual(["internal", "answer"])
  })

  it("meters the recovery of a verbalized tool call as an internal call", async () => {
    const execute = jest.fn().mockResolvedValue("ok")
    const provider = new MeteringTestProvider(
      stepsModel(
        [
          [
            ...textParts("Your request is noted. <call:default_api:notify{severity:high}/>"),
            finish("stop"),
          ],
        ],
        '{"severity":"high"}',
      ),
    )

    await consume(provider, {
      ...config,
      tools: [
        defineTool({
          name: "notify",
          description: "notify",
          inputSchema: z.object({ severity: z.string() }),
          execute,
        }),
      ],
    })

    expect(execute).toHaveBeenCalledWith({ severity: "high" }, expect.anything())
    const callKinds = meter.recordUsage.mock.calls.map(([args]) => args.callKind)
    expect(callKinds).toEqual(["internal", "answer"])
  })

  it("meters a text generation as an internal call", async () => {
    const provider = new MeteringTestProvider(generateModel())
    await provider.generateText({
      prompt: "Hi",
      config,
      callContext,
      additionalMetadata: {},
    })

    expect(meter.recordUsage).toHaveBeenCalledWith({
      callContext,
      model: AgentModel._Mock,
      provider: AgentProvider._Mock,
      callKind: "internal",
      usage: expect.objectContaining({ inputTokens: 120, outputTokens: 80 }),
    })
  })

  it("meters a structured-output generation as an internal call", async () => {
    const provider = new MeteringTestProvider(generateModel('{"answer":"Hi"}'))
    await provider.generateStructuredOutput({
      message: userMessage("Hi") as LLMChatMessage,
      schema: { type: "object", properties: { answer: { type: "string" } } },
      config,
      callContext,
      additionalMetadata: {},
    })

    expect(meter.recordUsage).toHaveBeenCalledWith(
      expect.objectContaining({ callKind: "internal" }),
    )
  })

  it("does not meter when no meter is wired in (the test providers)", async () => {
    // A provider built without a meter still works.
    const provider = new HarnessLlmProvider(profileOn(generateModel()))
    await provider.generateText({
      prompt: "Hi",
      config,
      callContext,
      additionalMetadata: {},
    })
    expect(meter.recordUsage).not.toHaveBeenCalled()
  })
})
