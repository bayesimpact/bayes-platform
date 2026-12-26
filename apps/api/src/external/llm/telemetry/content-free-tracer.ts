import type {
  Attributes,
  AttributeValue,
  Context,
  Exception,
  Link,
  Span,
  SpanContext,
  SpanOptions,
  SpanStatus,
  TimeInput,
  Tracer,
} from "@opentelemetry/api"

const METADATA_PREFIX = "ai.telemetry.metadata."

/** Tells a reader of the trace backend why the span shows no question and no answer. */
const CONTENT_RECORDED_ATTRIBUTE = `${METADATA_PREFIX}contentRecorded`

/**
 * The attributes a span keeps when the text of a conversation must not leave the platform:
 * names, ids, settings, timings and counts. It is a list of what is kept, so an attribute
 * someone adds later is dropped until it is written here.
 */
const KEPT_ATTRIBUTES: ReadonlySet<string> = new Set([
  "operation.name",
  "resource.name",
  "ai.operationId",
  "ai.telemetry.functionId",
  "ai.toolCall.name",
  "ai.toolCall.id",
  "ai.response.finishReason",
  "ai.response.id",
  "ai.response.model",
  "ai.response.timestamp",
  "ai.response.msToFirstChunk",
  "ai.response.msToFinish",
  "ai.response.avgOutputTokensPerSecond",
  "gen_ai.system",
  "llm.tool_call.emitted_from_unfinished_input",
  "llm.repeated_step_text.blocks",
  ...[
    "sessionId",
    "agentSessionId",
    "parentSessionId",
    "userId",
    "currentTurn",
    "spanLabel",
    "subAgentTraceId",
    "subAgentTraceUrl",
    "embeddingModel",
    "embeddingFallbackFrom",
    "embeddingModelMissing",
    "documentTagFilterTagId",
    "repairedMalformedToolCall",
    "recoveredLeakedToolCall",
    "environment",
    "contentRecorded",
  ].map((key) => `${METADATA_PREFIX}${key}`),
])

const KEPT_PREFIXES: readonly string[] = [
  "ai.model.",
  "ai.settings.",
  "ai.usage.",
  "gen_ai.request.",
  "gen_ai.response.",
  "gen_ai.usage.",
  ...["agent.", "tool.", "run.", "test.", "provider.", "model."].map(
    (prefix) => `${METADATA_PREFIX}${prefix}`,
  ),
]

function isKept(key: string): boolean {
  return KEPT_ATTRIBUTES.has(key) || KEPT_PREFIXES.some((prefix) => key.startsWith(prefix))
}

function withoutContent(attributes: Attributes): Attributes {
  return Object.fromEntries(Object.entries(attributes).filter(([key]) => isKept(key)))
}

/** The kind of an exception. Its message can quote the text the model wrote. */
function exceptionName(exception: Exception): string {
  if (typeof exception === "string") return "Error"
  return exception.name ?? "Error"
}

/** A span that passes on its timings, its status and the kept attributes, and nothing else. */
class ContentFreeSpan implements Span {
  constructor(private readonly span: Span) {}

  spanContext(): SpanContext {
    return this.span.spanContext()
  }

  setAttribute(key: string, value: AttributeValue): this {
    if (isKept(key)) this.span.setAttribute(key, value)
    return this
  }

  setAttributes(attributes: Attributes): this {
    this.span.setAttributes(withoutContent(attributes))
    return this
  }

  addEvent(
    name: string,
    attributesOrStartTime?: Attributes | TimeInput,
    startTime?: TimeInput,
  ): this {
    const isTime =
      attributesOrStartTime === undefined ||
      typeof attributesOrStartTime === "number" ||
      Array.isArray(attributesOrStartTime) ||
      attributesOrStartTime instanceof Date
    if (isTime) this.span.addEvent(name, attributesOrStartTime as TimeInput | undefined)
    else this.span.addEvent(name, withoutContent(attributesOrStartTime as Attributes), startTime)
    return this
  }

  addLink(link: Link): this {
    this.span.addLink({ context: link.context })
    return this
  }

  addLinks(links: Link[]): this {
    this.span.addLinks(links.map((link) => ({ context: link.context })))
    return this
  }

  setStatus(status: SpanStatus): this {
    this.span.setStatus({ code: status.code })
    return this
  }

  updateName(name: string): this {
    this.span.updateName(name)
    return this
  }

  end(endTime?: TimeInput): void {
    this.span.end(endTime)
  }

  isRecording(): boolean {
    return this.span.isRecording()
  }

  recordException(exception: Exception, time?: TimeInput): void {
    this.span.recordException({ name: exceptionName(exception) }, time)
  }
}

/**
 * A tracer whose spans carry no text of the conversation. The filter sits on the span
 * itself, so it also covers what a tool writes on the active span while it runs.
 */
export function contentFreeTracer(tracer: Pick<Tracer, "startSpan">): Pick<Tracer, "startSpan"> {
  return {
    startSpan(name: string, options: SpanOptions = {}, context?: Context): Span {
      const span = tracer.startSpan(
        name,
        {
          ...options,
          links: options.links?.map((link) => ({ context: link.context })),
          attributes: {
            ...withoutContent(options.attributes ?? {}),
            [CONTENT_RECORDED_ATTRIBUTE]: false,
          },
        },
        context,
      )
      return new ContentFreeSpan(span)
    },
  }
}
