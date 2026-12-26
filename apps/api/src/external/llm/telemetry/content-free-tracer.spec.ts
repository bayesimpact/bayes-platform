import { SpanStatusCode } from "@opentelemetry/api"
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base"
import { contentFreeTracer } from "./content-free-tracer"

describe("contentFreeTracer", () => {
  const exporter = new InMemorySpanExporter()
  const provider = new BasicTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(exporter)],
  })
  const tracer = contentFreeTracer(provider.getTracer("ai"))

  beforeEach(() => exporter.reset())
  afterAll(async () => {
    await provider.shutdown()
  })

  it("keeps the known attributes and drops the others, whoever writes them", () => {
    const span = tracer.startSpan("ai.toolCall", {
      attributes: { "ai.toolCall.name": "search", "ai.toolCall.args": "Ada" },
    })
    span.setAttribute("ai.response.msToFinish", 12)
    span.setAttribute("ai.telemetry.metadata.addedLater", "Ada")
    span.setAttributes({ "gen_ai.usage.input_tokens": 3, "gen_ai.input.messages": "Ada" })
    span.addEvent("ai.stream.firstChunk", {
      "ai.response.msToFirstChunk": 4,
      "ai.response.text": "Ada",
    })
    span.end()

    const [finished] = exporter.getFinishedSpans()
    expect(finished?.attributes).toEqual({
      "ai.toolCall.name": "search",
      "ai.response.msToFinish": 12,
      "gen_ai.usage.input_tokens": 3,
      "ai.telemetry.metadata.contentRecorded": false,
    })
    expect(finished?.events.map(({ name, attributes }) => ({ name, attributes }))).toEqual([
      { name: "ai.stream.firstChunk", attributes: { "ai.response.msToFirstChunk": 4 } },
    ])
  })

  it("says that a call failed, and with which kind of error, without its message", () => {
    const span = tracer.startSpan("ai.streamText")
    span.recordException(new TypeError("Ada is not a function"))
    span.setStatus({ code: SpanStatusCode.ERROR, message: "Ada is not a function" })
    span.end()

    const [finished] = exporter.getFinishedSpans()
    expect(finished?.status).toEqual({ code: SpanStatusCode.ERROR })
    expect(finished?.events[0]?.attributes).toEqual({ "exception.type": "TypeError" })
  })
})
