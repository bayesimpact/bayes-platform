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
      stopPolicy: stopPolicyFor({}),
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
})
