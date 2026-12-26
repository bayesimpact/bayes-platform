import { Logger } from "@nestjs/common"
import {
  type Attributes,
  type Context,
  context,
  type Span,
  SpanStatusCode,
  type Tracer,
  trace,
} from "@opentelemetry/api"
import { toModelTools } from "@/external/llm/gateway/model-tools"
import type {
  Message,
  ModelRequest,
  ModelResult,
  ObjectResult,
  RawExchange,
  StepTrace,
  TokenUsage,
  ToolCall,
  TurnSummary,
  TurnTrace,
  TurnTracer,
} from "@/external/llm/harness"
import { contentFreeTracer } from "./content-free-tracer"
import {
  RAW_LLM_REQUEST_ATTR,
  RAW_LLM_RESPONSE_ATTR,
  RAW_LLM_RESPONSE_STRIPPED_ATTR,
} from "./raw-llm-attributes"

const logger = new Logger("HarnessTracer")
/**
 * A model that writes a tool call in its text instead of calling it means the
 * tool never ran, and the user never sees the tag: logged loudly so that
 * monitoring catches it.
 */
const leakedToolCallLogger = new Logger("LeakedToolCall")

/**
 * The tracer the platform's LLM spans go through. The collector keeps only
 * the spans of this tracer (`instrumentation_scope.name == "ai"`), the name
 * the AI SDK used.
 */
const TRACER_NAME = "ai"

/** What a traced generation gives back: a text, its usage and the raw exchange. */
export type GenerationOutcome = Pick<ObjectResult<unknown>, "text" | "usage" | "raw" | "response"> &
  Partial<Pick<ModelResult, "finishReason" | "leakedToolCalls">>

export type HarnessTracerOptions = {
  /** Names the operation (`LLMProvider.streamChatResponse [3 turn(s)]`). */
  functionId: string
  /** Sent as `ai.telemetry.metadata.*` on every span. */
  metadata: Record<string, string | number | boolean | string[] | undefined>
  model: { provider: string; modelId: string }
  settings: { maxOutputTokens?: number; temperature?: number; maxRetries?: number }
  /** Names the model in the logs (the agent's model). */
  agentModel: string
  /** Defaults to the tracer named `ai`. */
  tracer?: Tracer
  /**
   * The conversation keeps counters only: the spans keep their timings, their status, their
   * token counts and their names, and carry no text (see content-free-tracer.ts).
   */
  countersOnly?: boolean
}

/** Drops the attributes with no value, as the AI SDK did. */
function defined(attributes: Record<string, unknown>): Attributes {
  const kept: Attributes = {}
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null) kept[key] = value as Attributes[string]
  }
  return kept
}

function usageAttributes(usage: TokenUsage): Attributes {
  return defined({
    "ai.usage.inputTokens": usage.inputTokens,
    "ai.usage.inputTokenDetails.noCacheTokens": usage.inputTokenDetails?.noCacheTokens,
    "ai.usage.inputTokenDetails.cacheReadTokens": usage.inputTokenDetails?.cacheReadTokens,
    "ai.usage.inputTokenDetails.cacheWriteTokens": usage.inputTokenDetails?.cacheWriteTokens,
    "ai.usage.outputTokens": usage.outputTokens,
    "ai.usage.outputTokenDetails.textTokens": usage.outputTokenDetails?.textTokens,
    "ai.usage.outputTokenDetails.reasoningTokens": usage.outputTokenDetails?.reasoningTokens,
    "ai.usage.totalTokens": usage.totalTokens,
    "ai.usage.reasoningTokens": usage.outputTokenDetails?.reasoningTokens,
    "ai.usage.cachedInputTokens": usage.inputTokenDetails?.cacheReadTokens,
  })
}

function rawAttributes(raw: RawExchange): Attributes {
  return defined({
    [RAW_LLM_REQUEST_ATTR]: raw.request,
    [RAW_LLM_RESPONSE_ATTR]: raw.response,
    [RAW_LLM_RESPONSE_STRIPPED_ATTR]: raw.strippedResponse,
  })
}

/** The calls of a step, as the AI SDK recorded them. */
function toolCallsJson(calls: readonly ToolCall[]): string | undefined {
  if (calls.length === 0) return undefined
  return JSON.stringify(
    calls.map((call) => ({
      type: "tool-call",
      toolCallId: call.id,
      toolName: call.toolName,
      input: call.input,
    })),
  )
}

/** One of our messages in the shape the AI SDK recorded it (its `ModelMessage`). */
function toTelemetryMessage(message: Message): unknown {
  if (message.role === "system") return { role: "system", content: message.text }
  if (message.role === "user") {
    if (message.attachments.length === 0) return { role: "user", content: message.text }
    return {
      role: "user",
      content: [
        ...(message.text ? [{ type: "text", text: message.text }] : []),
        ...message.attachments.map((attachment) => ({
          type: attachment.type,
          mediaType: attachment.mediaType,
          data: attachment.data instanceof URL ? attachment.data.toString() : "[bytes]",
        })),
      ],
    }
  }
  if (message.role === "assistant") {
    return {
      role: "assistant",
      content: message.parts.map((part) =>
        part.type === "tool-call"
          ? {
              type: "tool-call",
              toolCallId: part.call.id,
              toolName: part.call.toolName,
              input: part.call.input,
            }
          : { type: part.type, text: part.text },
      ),
    }
  }
  return {
    role: "tool",
    content: message.results.map((result) => ({
      type: "tool-result",
      toolCallId: result.callId,
      toolName: result.toolName,
      output: result.isError
        ? {
            type: "error-text",
            value: result.output instanceof Error ? result.output.message : result.output,
          }
        : (result.modelOutput ?? result.output),
    })),
  }
}

function toTelemetryMessages(messages: readonly Message[]): unknown[] {
  return messages.map(toTelemetryMessage)
}

function textOf(parts: ModelResult["parts"], type: "text" | "reasoning"): string {
  return parts.map((part) => (part.type === type ? part.text : "")).join("")
}

function recordError(span: Span, error: unknown): void {
  if (error instanceof Error) {
    span.recordException({ name: error.name, message: error.message, stack: error.stack })
    span.setStatus({ code: SpanStatusCode.ERROR, message: error.message })
  } else {
    span.setStatus({ code: SpanStatusCode.ERROR })
  }
}

/**
 * Traces a turn as the AI SDK did, so the traces and the dashboards read the
 * same: an `ai.streamText` span for the turn, an `ai.streamText.doStream`
 * span per step, an `ai.toolCall` span per tool call, and the `ai.*` and
 * `gen_ai.*` attributes the collector maps for Phoenix. The raw exchange with
 * the model goes on the span of its step.
 */
export class HarnessTracer implements TurnTracer {
  private readonly tracer: Pick<Tracer, "startSpan">

  constructor(private readonly options: HarnessTracerOptions) {
    const tracer = options.tracer ?? trace.getTracer(TRACER_NAME)
    this.tracer = options.countersOnly ? contentFreeTracer(tracer) : tracer
  }

  startTurn(prompt: { system?: string; messages: readonly Message[] }): TurnTrace {
    const span = this.tracer.startSpan(
      "ai.streamText",
      {
        attributes: {
          ...this.operationAttributes("ai.streamText"),
          ...this.baseAttributes(),
          "ai.prompt": JSON.stringify({
            system: prompt.system,
            messages: toTelemetryMessages(prompt.messages),
          }),
        },
      },
      context.active(),
    )
    return new OtelTurnTrace(this, span, trace.setSpan(context.active(), span))
  }

  /**
   * Traces one generation as the AI SDK's `generateText` did: an
   * `ai.generateText` span and its `ai.generateText.doGenerate` child, which
   * holds the raw exchange. Outside a turn the parent is the active context,
   * and the collector makes it a root.
   */
  async traceGeneration<Result extends GenerationOutcome>({
    request,
    run,
    label,
    parent = context.active(),
  }: {
    request: ModelRequest
    run: () => Promise<Result>
    /** Extra metadata that names the call (`{ repairedMalformedToolCall: "x" }`). */
    label?: Record<string, string>
    parent?: Context
  }): Promise<Result> {
    const span = this.startSpan(
      "ai.generateText",
      {
        ...this.operationAttributes("ai.generateText"),
        ...this.baseAttributes(label),
        "ai.prompt": JSON.stringify(
          defined({ system: request.system, messages: toTelemetryMessages(request.messages) }),
        ),
      },
      parent,
    )
    const callSpan = this.startSpan(
      "ai.generateText.doGenerate",
      {
        ...this.operationAttributes("ai.generateText.doGenerate"),
        ...this.baseAttributes(label),
        ...this.modelCallAttributes(request),
      },
      trace.setSpan(parent, span),
    )
    try {
      const result = await run()
      const finishReason = result.finishReason ?? "stop"
      callSpan.setAttributes({
        ...this.responseAttributes({
          finishReason,
          usage: result.usage,
          response: result.response,
        }),
        "ai.response.text": result.text,
        ...rawAttributes(result.raw),
      })
      span.setAttributes({
        "ai.response.finishReason": finishReason,
        "ai.response.text": result.text,
        ...usageAttributes(result.usage),
      })
      if (result.leakedToolCalls?.length) {
        this.logLeakedToolCalls(
          result.leakedToolCalls.map((leakedCall) => leakedCall.name),
          (request.tools ?? []).map((tool) => tool.name),
        )
      }
      return result
    } catch (error) {
      recordError(callSpan, error)
      recordError(span, error)
      throw error
    } finally {
      callSpan.end()
      span.end()
    }
  }

  /** @internal */
  operationAttributes(operationId: string): Attributes {
    const { functionId } = this.options
    return {
      "operation.name": `${operationId} ${functionId}`,
      "resource.name": functionId,
      "ai.operationId": operationId,
      "ai.telemetry.functionId": functionId,
    }
  }

  /** @internal */
  metadataAttributes(extra: Record<string, string> = {}): Attributes {
    return defined(
      Object.fromEntries(
        Object.entries({ ...this.options.metadata, ...extra }).map(([key, value]) => [
          `ai.telemetry.metadata.${key}`,
          value,
        ]),
      ),
    )
  }

  /** @internal */
  baseAttributes(extraMetadata?: Record<string, string>): Attributes {
    const { model, settings } = this.options
    return {
      "ai.model.provider": model.provider,
      "ai.model.id": model.modelId,
      ...defined(
        Object.fromEntries(
          Object.entries(settings).map(([key, value]) => [`ai.settings.${key}`, value]),
        ),
      ),
      ...this.metadataAttributes(extraMetadata),
    }
  }

  /** @internal */
  modelCallAttributes(request: ModelRequest): Attributes {
    const { model, settings } = this.options
    return defined({
      "ai.model.provider": model.provider,
      "ai.model.id": model.modelId,
      "ai.prompt.messages": JSON.stringify(
        toTelemetryMessages([
          ...(request.system ? [{ role: "system" as const, text: request.system }] : []),
          ...request.messages,
        ]),
      ),
      "ai.prompt.toolChoice": request.tools?.length ? JSON.stringify({ type: "auto" }) : undefined,
      "gen_ai.system": model.provider,
      "gen_ai.request.model": model.modelId,
      "gen_ai.request.max_tokens": request.maxOutputTokens,
      "gen_ai.request.temperature": settings.temperature,
    })
  }

  /** @internal */
  responseAttributes({
    finishReason,
    usage,
    response,
  }: Pick<ModelResult, "finishReason" | "usage" | "response">): Attributes {
    const responseModel = response.modelId ?? this.options.model.modelId
    return defined({
      "ai.response.finishReason": finishReason,
      "ai.response.id": response.id,
      "ai.response.model": responseModel,
      "ai.response.timestamp": (response.timestamp ?? new Date()).toISOString(),
      ...usageAttributes(usage),
      "gen_ai.response.finish_reasons": [finishReason],
      "gen_ai.response.id": response.id,
      "gen_ai.response.model": responseModel,
      "gen_ai.usage.input_tokens": usage.inputTokens,
      "gen_ai.usage.output_tokens": usage.outputTokens,
    })
  }

  /** @internal */
  startSpan(name: string, attributes: Attributes, parent: Context): Span {
    return this.tracer.startSpan(name, { attributes }, parent)
  }

  /** @internal */
  logLeakedToolCalls(leakedToolNames: string[], declaredToolNames: string[]): void {
    leakedToolCallLogger.error(
      `model verbalized tool call(s) in the text channel instead of calling them — NOT executed: ${JSON.stringify(
        leakedToolNames,
      )} (declared: ${JSON.stringify(declaredToolNames)}, model: ${this.options.agentModel})`,
    )
  }

  /** @internal */
  logUnfinishedToolCalls(toolNames: string[]): void {
    logger.warn("Emitted tool calls the provider dropped for malformed arguments", {
      model: this.options.agentModel,
      toolNames,
    })
  }
}

class OtelTurnTrace implements TurnTrace {
  constructor(
    private readonly tracer: HarnessTracer,
    private readonly span: Span,
    private readonly turnContext: Context,
  ) {}

  startStep(request: ModelRequest): StepTrace {
    const span = this.tracer.startSpan(
      "ai.streamText.doStream",
      {
        ...this.tracer.operationAttributes("ai.streamText.doStream"),
        ...this.tracer.baseAttributes(),
        ...this.tracer.modelCallAttributes(request),
      },
      this.turnContext,
    )
    // The tools as the model is told of them: their JSON Schemas take a moment to build.
    void toModelTools(request.tools, { strict: false })
      .then(({ tools }) => {
        if (tools)
          span.setAttribute(
            "ai.prompt.tools",
            tools.map((tool) => JSON.stringify(tool)),
          )
      })
      .catch(() => {})
    const declaredToolNames = (request.tools ?? []).map((tool) => tool.name)
    return new OtelStepTrace(this.tracer, span, declaredToolNames)
  }

  async traceToolCall<T>(call: ToolCall, run: () => Promise<T>): Promise<T> {
    const span = this.tracer.startSpan(
      "ai.toolCall",
      {
        ...this.tracer.operationAttributes("ai.toolCall"),
        ...this.tracer.metadataAttributes(),
        "ai.toolCall.name": call.toolName,
        "ai.toolCall.id": call.id,
        "ai.toolCall.args": JSON.stringify(call.input),
      },
      this.turnContext,
    )
    try {
      // The tool runs with its span active: what it traces (a sub-agent, an
      // embedding) hangs under it, and `trace.getActiveSpan()` is this span.
      const output = await context.with(trace.setSpan(this.turnContext, span), run)
      try {
        span.setAttribute("ai.toolCall.result", JSON.stringify(output))
      } catch {
        // An output that does not serialize is not recorded.
      }
      return output
    } catch (error) {
      recordError(span, error)
      throw error
    } finally {
      span.end()
    }
  }

  traceSideCall<Value>(
    label: Record<string, string>,
    request: ModelRequest,
    run: () => Promise<ObjectResult<Value>>,
  ): Promise<ObjectResult<Value>> {
    return this.tracer.traceGeneration({ label, request, run, parent: this.turnContext })
  }

  end(summary: TurnSummary): void {
    this.span.setAttributes(
      defined({
        "ai.response.finishReason": summary.finishReason,
        "ai.response.text": summary.text,
        "ai.response.toolCalls": toolCallsJson(summary.toolCalls),
        ...usageAttributes(summary.usage),
      }),
    )
    this.span.end()
  }

  fail(error: unknown): void {
    recordError(this.span, error)
    this.span.end()
  }
}

class OtelStepTrace implements StepTrace {
  private readonly startedAt = Date.now()

  constructor(
    private readonly tracer: HarnessTracer,
    private readonly span: Span,
    private readonly declaredToolNames: string[],
  ) {}

  firstChunk(): void {
    const msToFirstChunk = Date.now() - this.startedAt
    this.span.addEvent("ai.stream.firstChunk", { "ai.response.msToFirstChunk": msToFirstChunk })
    this.span.setAttribute("ai.response.msToFirstChunk", msToFirstChunk)
  }

  end(result: ModelResult, toolCalls: ToolCall[]): void {
    const msToFinish = Date.now() - this.startedAt
    this.span.addEvent("ai.stream.finish")
    const reasoning = textOf(result.parts, "reasoning")
    this.span.setAttributes(
      defined({
        "ai.response.msToFinish": msToFinish,
        "ai.response.avgOutputTokensPerSecond":
          msToFinish > 0 ? (1000 * (result.usage.outputTokens ?? 0)) / msToFinish : undefined,
        ...this.tracer.responseAttributes(result),
        "ai.response.toolCalls": toolCallsJson(toolCalls),
        "ai.response.text": textOf(result.parts, "text"),
        "ai.response.reasoning": reasoning || undefined,
        ...rawAttributes(result.raw),
      }),
    )
    if (result.recoveredUnfinishedToolCalls.length > 0) {
      this.span.setAttribute(
        "llm.tool_call.emitted_from_unfinished_input",
        result.recoveredUnfinishedToolCalls.join(","),
      )
      this.tracer.logUnfinishedToolCalls(result.recoveredUnfinishedToolCalls)
    }
    if (result.leakedToolCalls.length > 0) {
      this.tracer.logLeakedToolCalls(
        result.leakedToolCalls.map((leakedCall) => leakedCall.name),
        this.declaredToolNames,
      )
    }
    this.span.end()
  }

  fail(error: unknown): void {
    recordError(this.span, error)
    this.span.end()
  }
}
