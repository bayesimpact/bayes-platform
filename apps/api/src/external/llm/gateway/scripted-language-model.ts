import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3Content,
  LanguageModelV3GenerateResult,
  LanguageModelV3StreamPart,
  LanguageModelV3StreamResult,
  LanguageModelV3Usage,
} from "@ai-sdk/provider"

/** What the model answers to one call. */
export type ScriptedAnswer = {
  /** The text, in one block. An array streams it in several deltas. */
  text?: string | string[]
  reasoning?: string
  toolCalls?: { toolName: string; input: unknown; callId?: string }[]
  usage?: { inputTokens?: number; outputTokens?: number }
}

/** One call of the script: an answer, or the error the call fails with. */
export type ScriptedCall = ScriptedAnswer | Error

function toUsage(usage: ScriptedAnswer["usage"]): LanguageModelV3Usage {
  const inputTokens = usage?.inputTokens ?? 10
  const outputTokens = usage?.outputTokens ?? 5
  return {
    inputTokens: { total: inputTokens, noCache: inputTokens, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: outputTokens, text: outputTokens, reasoning: 0 },
  }
}

/**
 * An AI SDK model that answers from a script, one entry per call, and records
 * the calls it got. It stands in for a real model in the tests and for the
 * mock provider, without the network.
 */
export class ScriptedLanguageModel implements LanguageModelV3 {
  readonly specificationVersion = "v3"
  readonly provider = "scripted"
  readonly calls: LanguageModelV3CallOptions[] = []
  private readonly script: ScriptedCall[]

  constructor(
    script: ScriptedCall[],
    readonly modelId = "scripted-model",
    readonly supportedUrls: Record<string, RegExp[]> = {},
  ) {
    this.script = [...script]
  }

  async doGenerate(options: LanguageModelV3CallOptions): Promise<LanguageModelV3GenerateResult> {
    const answer = this.next(options)
    const content: LanguageModelV3Content[] = [
      ...(answer.reasoning ? [{ type: "reasoning" as const, text: answer.reasoning }] : []),
      ...(answer.text !== undefined
        ? [{ type: "text" as const, text: [answer.text].flat().join("") }]
        : []),
      ...this.toolCallsOf(answer),
    ]
    return {
      content,
      finishReason: this.finishReasonOf(answer),
      usage: toUsage(answer.usage),
      warnings: [],
      request: { body: { prompt: options.prompt } },
    }
  }

  async doStream(options: LanguageModelV3CallOptions): Promise<LanguageModelV3StreamResult> {
    const answer = this.next(options)
    const parts: LanguageModelV3StreamPart[] = [{ type: "stream-start", warnings: [] }]
    if (answer.reasoning) {
      parts.push(
        { type: "reasoning-start", id: "reasoning-1" },
        { type: "reasoning-delta", id: "reasoning-1", delta: answer.reasoning },
        { type: "reasoning-end", id: "reasoning-1" },
      )
    }
    if (answer.text !== undefined) {
      parts.push(
        { type: "text-start", id: "text-1" },
        ...[answer.text]
          .flat()
          .map((delta): LanguageModelV3StreamPart => ({ type: "text-delta", id: "text-1", delta })),
        { type: "text-end", id: "text-1" },
      )
    }
    parts.push(...this.toolCallsOf(answer), {
      type: "finish",
      finishReason: this.finishReasonOf(answer),
      usage: toUsage(answer.usage),
    })
    return {
      stream: new ReadableStream({
        start(controller) {
          for (const part of parts) controller.enqueue(part)
          controller.close()
        },
      }),
      request: { body: { prompt: options.prompt } },
    }
  }

  private next(options: LanguageModelV3CallOptions): ScriptedAnswer {
    this.calls.push(options)
    const call = this.script.shift()
    if (call === undefined) throw new Error("The scripted model has no answer left")
    if (call instanceof Error) throw call
    return call
  }

  private toolCallsOf(answer: ScriptedAnswer) {
    return (answer.toolCalls ?? []).map((toolCall, index) => ({
      type: "tool-call" as const,
      toolCallId: toolCall.callId ?? `call-${index + 1}`,
      toolName: toolCall.toolName,
      input: typeof toolCall.input === "string" ? toolCall.input : JSON.stringify(toolCall.input),
    }))
  }

  private finishReasonOf(answer: ScriptedAnswer): LanguageModelV3GenerateResult["finishReason"] {
    return answer.toolCalls?.length
      ? { unified: "tool-calls", raw: "tool_calls" }
      : { unified: "stop", raw: "stop" }
  }
}
