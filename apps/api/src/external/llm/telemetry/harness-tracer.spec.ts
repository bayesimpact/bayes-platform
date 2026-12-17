import { Logger } from "@nestjs/common"
import { trace } from "@opentelemetry/api"
import {
  InMemorySpanExporter,
  type ReadableSpan,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base"
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node"
import { z } from "zod"
import {
  AgentTurn,
  ObjectSchema,
  ScriptedModelGateway,
  type ScriptedStep,
  stopPolicyFor,
  type Tool,
  ToolBox,
} from "@/external/llm/harness"
import { HarnessTracer } from "./harness-tracer"
import { RAW_LLM_REQUEST_ATTR, RAW_LLM_RESPONSE_ATTR } from "./raw-llm-attributes"

describe("HarnessTracer", () => {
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

  /** A tool that writes on the active span, as the sub-agent and the retrieval tools do. */
  const subAgentTool: Tool = {
    name: "askExpert",
    role: "roundTrip",
    description: "Asks the expert agent",
    inputSchema: ObjectSchema.zod(z.object({ question: z.string() })),
    execute: async () => {
      const activeSpan = trace.getActiveSpan()
      activeSpan?.setAttribute("ai.telemetry.metadata.subAgentTraceId", "sub-agent-trace")
      activeSpan?.setAttribute("ai.telemetry.metadata.embeddingModel", "text-embedding-005")
      return { answer: "From 10 euros." }
    },
  }

  async function runTurn(script: ScriptedStep[]) {
    const gateway = new ScriptedModelGateway(script)
    const turn = new AgentTurn({
      gateway,
      toolBox: new ToolBox([subAgentTool]),
      stopPolicy: stopPolicyFor(new ToolBox([subAgentTool])),
      tracer: new HarnessTracer({
        functionId: "LLMProvider.streamChatResponse [1 turn(s)]",
        metadata: { sessionId: "trace-1", currentTurn: 1, userMessage: "What are your plans?" },
        model: { provider: "google.vertex.chat", modelId: "gemini-3.5-flash" },
        settings: { maxOutputTokens: 100, temperature: 0.2, maxRetries: 2 },
        agentModel: "gemini-3.5-flash",
      }),
      maxOutputTokens: 100,
    })
    for await (const _event of turn.run({
      system: "Be brief.",
      messages: [{ role: "user", text: "What are your plans?", attachments: [] }],
    })) {
      // Drained for its spans.
    }
    const spans = exporter.getFinishedSpans()
    const named = (name: string) => spans.filter((span) => span.name === name)
    return { spans, named }
  }

  const parentOf = (span: ReadableSpan) => span.parentSpanContext?.spanId

  it("traces the turn, its steps and its tool calls as the AI SDK did, under the `ai` tracer", async () => {
    const { spans, named } = await runTurn([
      { toolCalls: [{ toolName: "askExpert", input: { question: "plans?" } }] },
      { text: "From 10 euros." },
    ])

    const [turn] = named("ai.streamText")
    expect(named("ai.streamText.doStream")).toHaveLength(2)
    expect(named("ai.toolCall")).toHaveLength(1)
    for (const span of spans) expect(span.instrumentationScope.name).toBe("ai")
    for (const span of [...named("ai.streamText.doStream"), ...named("ai.toolCall")]) {
      expect(parentOf(span)).toBe(turn?.spanContext().spanId)
    }
    expect(turn?.attributes).toMatchObject({
      "operation.name": "ai.streamText LLMProvider.streamChatResponse [1 turn(s)]",
      "ai.telemetry.functionId": "LLMProvider.streamChatResponse [1 turn(s)]",
      "ai.telemetry.metadata.sessionId": "trace-1",
      "ai.telemetry.metadata.currentTurn": 1,
      "ai.telemetry.metadata.userMessage": "What are your plans?",
      "ai.model.provider": "google.vertex.chat",
      "ai.settings.maxOutputTokens": 100,
      "ai.response.text": "From 10 euros.",
      "ai.usage.inputTokens": 20,
    })
  })

  it("puts the model call's attributes and its raw exchange on the step's span", async () => {
    const { named } = await runTurn([{ text: "From 10 euros." }])

    expect(named("ai.streamText.doStream")[0]?.attributes).toMatchObject({
      "gen_ai.request.model": "gemini-3.5-flash",
      "gen_ai.response.model": "gemini-3.5-flash",
      "gen_ai.request.temperature": 0.2,
      "gen_ai.usage.input_tokens": 10,
      "gen_ai.usage.output_tokens": 5,
      "ai.response.text": "From 10 euros.",
      "ai.response.finishReason": "stop",
      [RAW_LLM_RESPONSE_ATTR]: "From 10 euros.",
    })
    expect(named("ai.streamText.doStream")[0]?.attributes[RAW_LLM_REQUEST_ATTR]).toBeUndefined()
  })

  it("makes the tool call's span the active one while the tool runs", async () => {
    const { named } = await runTurn([
      { toolCalls: [{ toolName: "askExpert", input: { question: "plans?" } }] },
      { text: "Done." },
    ])

    expect(named("ai.toolCall")[0]?.attributes).toMatchObject({
      "ai.toolCall.name": "askExpert",
      "ai.toolCall.id": "call-1",
      "ai.toolCall.args": '{"question":"plans?"}',
      "ai.toolCall.result": '{"answer":"From 10 euros."}',
      "ai.telemetry.metadata.subAgentTraceId": "sub-agent-trace",
      "ai.telemetry.metadata.embeddingModel": "text-embedding-005",
    })
  })

  describe("a generation outside a turn", () => {
    const tracer = new HarnessTracer({
      functionId: "LLMProvider.generateStructuredOutput",
      metadata: { sessionId: "trace-1", outputSchema: '{"type":"object"}' },
      model: { provider: "google.vertex.chat", modelId: "gemini-3.5-flash" },
      settings: { temperature: 0, maxRetries: 0 },
      agentModel: "gemini-3.5-flash",
    })
    const request = {
      system: "Give it a title.",
      messages: [{ role: "user" as const, text: "Our plans", attachments: [] }],
    }
    const generated = {
      text: '{"title":"Plans"}',
      usage: {
        inputTokens: 8,
        inputTokenDetails: {
          noCacheTokens: 8,
          cacheReadTokens: undefined,
          cacheWriteTokens: undefined,
        },
        outputTokens: 4,
        outputTokenDetails: { textTokens: 4, reasoningTokens: undefined },
        totalTokens: 12,
      },
      raw: { request: '{"contents":[]}', response: '{"candidates":[]}' },
      response: {},
    }

    it("traces it as the AI SDK's generateText, with the raw exchange on the model call", async () => {
      await tracer.traceGeneration({ request, run: async () => generated })

      const spans = exporter.getFinishedSpans()
      const root = spans.find((span) => span.name === "ai.generateText")
      const call = spans.find((span) => span.name === "ai.generateText.doGenerate")
      expect(parentOf(call as ReadableSpan)).toBe(root?.spanContext().spanId)
      expect(root?.attributes).toMatchObject({
        "operation.name": "ai.generateText LLMProvider.generateStructuredOutput",
        "ai.telemetry.metadata.outputSchema": '{"type":"object"}',
        "ai.response.text": '{"title":"Plans"}',
        "ai.usage.inputTokens": 8,
      })
      expect(call?.attributes).toMatchObject({
        "gen_ai.usage.output_tokens": 4,
        [RAW_LLM_REQUEST_ATTR]: '{"contents":[]}',
        [RAW_LLM_RESPONSE_ATTR]: '{"candidates":[]}',
      })
    })

    it("records the error on both spans", async () => {
      await expect(
        tracer.traceGeneration({
          request,
          run: async () => Promise.reject(new Error("Service unavailable")),
        }),
      ).rejects.toThrow("Service unavailable")

      const statuses = exporter.getFinishedSpans().map((span) => span.status.message)
      expect(statuses).toEqual(["Service unavailable", "Service unavailable"])
    })

    it("logs the tool calls the model wrote in its text, with the declared tools and the model", async () => {
      const error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => {})

      await tracer.traceGeneration({
        request: { ...request, tools: [subAgentTool] },
        run: async () => ({
          ...generated,
          leakedToolCalls: [{ name: "askExpert", raw: "<call>" }],
        }),
      })

      expect(error).toHaveBeenCalledWith(
        expect.stringContaining(
          'NOT executed: ["askExpert"] (declared: ["askExpert"], model: gemini-3.5-flash)',
        ),
      )
      error.mockRestore()
    })
  })
})
