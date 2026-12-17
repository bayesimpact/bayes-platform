import type { LeakedToolCall } from "./leaked-tool-call-detector"
import type {
  ModelGateway,
  ModelOutputPart,
  ModelRequest,
  ModelResult,
  ModelStreamEvent,
  ObjectResult,
} from "./model-gateway"
import type { ObjectSchema } from "./object-schema"
import { StructuredOutputError } from "./structured-output-error"
import type { TokenUsage } from "./token-usage"

/** What the model answers to one call. */
export type ScriptedStep = {
  /** The text, in one piece. An array streams it in several pieces. */
  text?: string | string[]
  /** `input` is sent as JSON, unless it is already a string (the raw arguments). */
  toolCalls?: { toolName: string; input: unknown; callId?: string }[]
  /** The object of a structured output. */
  object?: unknown
  leakedToolCalls?: LeakedToolCall[]
  usage?: Partial<Pick<TokenUsage, "inputTokens" | "outputTokens">>
}

/** A gateway that answers from a script, one entry per call, and records the requests. */
export class ScriptedModelGateway implements ModelGateway {
  readonly requests: ModelRequest[] = []
  private readonly script: (ScriptedStep | Error)[]

  constructor(script: (ScriptedStep | Error)[]) {
    this.script = [...script]
  }

  async *streamStep(request: ModelRequest): AsyncGenerator<ModelStreamEvent> {
    const step = this.next(request)
    for (const text of [step.text ?? []].flat()) yield { type: "text", text }
    const result = this.resultOf(step)
    for (const part of result.parts) {
      if (part.type === "tool-call") {
        yield {
          type: "tool-call",
          callId: part.callId,
          toolName: part.toolName,
          rawInput: part.rawInput,
        }
      }
    }
    yield { type: "finish", result }
  }

  async generate(request: ModelRequest): Promise<ModelResult> {
    return this.resultOf(this.next(request))
  }

  async generateObject<Value>(
    request: ModelRequest & { schema: ObjectSchema<Value> },
  ): Promise<ObjectResult<Value>> {
    const step = this.next(request)
    const result = this.resultOf(step)
    const text = JSON.stringify(step.object)
    const parsed = request.schema.parse(step.object)
    if (!parsed.success) throw new StructuredOutputError("schema_mismatch", text)
    return { object: parsed.value, text, usage: result.usage, raw: result.raw, response: {} }
  }

  private next(request: ModelRequest): ScriptedStep {
    // The turn adds to its conversation as it goes: each request keeps its own list.
    this.requests.push({ ...request, messages: [...request.messages] })
    const step = this.script.shift()
    if (step === undefined) throw new Error("The scripted gateway has no answer left")
    if (step instanceof Error) throw step
    return step
  }

  private resultOf(step: ScriptedStep): ModelResult {
    const text = [step.text ?? []].flat().join("")
    const toolCalls = step.toolCalls ?? []
    const parts: ModelOutputPart[] = [
      ...(text ? [{ type: "text" as const, text }] : []),
      ...toolCalls.map((toolCall, index) => ({
        type: "tool-call" as const,
        callId: toolCall.callId ?? `call-${index + 1}`,
        toolName: toolCall.toolName,
        rawInput:
          typeof toolCall.input === "string" ? toolCall.input : JSON.stringify(toolCall.input),
      })),
    ]
    const inputTokens = step.usage?.inputTokens ?? 10
    const outputTokens = step.usage?.outputTokens ?? 5
    return {
      parts,
      usage: {
        inputTokens,
        inputTokenDetails: {
          noCacheTokens: inputTokens,
          cacheReadTokens: undefined,
          cacheWriteTokens: undefined,
        },
        outputTokens,
        outputTokenDetails: { textTokens: outputTokens, reasoningTokens: undefined },
        totalTokens: inputTokens + outputTokens,
      },
      finishReason: toolCalls.length > 0 ? "tool-calls" : "stop",
      raw: { response: text },
      leakedToolCalls: step.leakedToolCalls ?? [],
      recoveredUnfinishedToolCalls: [],
      response: {},
    }
  }
}
