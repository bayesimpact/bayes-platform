import type { LeakedToolCall } from "./leaked-tool-call-detector"
import type { AssistantPart, Message, ToolCall, ToolResult } from "./message"
import type { ModelGateway, ModelRequest, ModelResult } from "./model-gateway"
import type { CompletedStep, StopPolicy } from "./stop-policy"
import { sumTokenUsage, type TokenUsage } from "./token-usage"
import type { Tool } from "./tool"
import type { ToolBox } from "./tool-box"
import type { LeakedToolCallRecovery, ToolInputRepair } from "./tool-call-recovery"
import type { TurnEvent } from "./turn-event"
import { NoopTurnTracer, type StepTrace, type TurnTrace, type TurnTracer } from "./turn-tracer"

/** How a turn went, once it ended. */
export type TurnOutcome = {
  steps: CompletedStep[]
  /** The usage of all the steps. */
  usage: TokenUsage
  /** The tool calls the model wrote in its text instead of calling them: none ran. */
  leakedToolCalls: LeakedToolCall[]
  /** The tools that ran without error during the turn. */
  executedToolNames: Set<string>
}

/** A tool call of the model, checked against the tool it names. */
type CheckedCall = {
  call: ToolCall
  providerMetadata?: AssistantPart["providerMetadata"]
} & ({ tool: Tool; error?: undefined } | { tool?: Tool; error: Error })

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

const textOf = (result: ModelResult): string =>
  result.parts.map((part) => (part.type === "text" ? part.text : "")).join("")

/**
 * One turn of an agent: it calls the model, runs the tools the model calls,
 * gives it their results, and calls it again, until the model answers
 * without calling a tool or a stop policy ends the turn. Each call to the
 * model is a step.
 *
 * A tool call whose arguments do not fit the tool is repaired when a repair
 * is given. Otherwise, as a call to a tool that does not exist, its error
 * goes back to the model as the call's result, and the model can call again.
 */
export class AgentTurn {
  private readonly tracer: TurnTracer

  constructor(
    private readonly options: {
      gateway: ModelGateway
      toolBox: ToolBox
      stopPolicy: StopPolicy
      tracer?: TurnTracer
      repair?: ToolInputRepair
      /** Runs, once the turn has answered, the tool calls the model wrote in its text. */
      leakedToolCallRecovery?: LeakedToolCallRecovery
      maxOutputTokens?: number
    },
  ) {
    this.tracer = options.tracer ?? new NoopTurnTracer()
  }

  /**
   * Runs the turn. The events come as they happen, the outcome is the
   * generator's return value. A turn stopped by its consumer ends its trace
   * with the steps that ended.
   */
  async *run({
    system,
    messages,
  }: {
    system?: string
    messages: readonly Message[]
  }): AsyncGenerator<TurnEvent, TurnOutcome> {
    const { toolBox, stopPolicy, maxOutputTokens, leakedToolCallRecovery } = this.options
    const trace = this.tracer.startTurn({ system, messages })
    const conversation: Message[] = [...messages]
    const steps: CompletedStep[] = []
    const usages: TokenUsage[] = []
    const leakedToolCalls: LeakedToolCall[] = []
    const executedToolNames = new Set<string>()
    let lastResult: { result: ModelResult; calls: ToolCall[] } | undefined
    let ended = false

    const endTrace = () => {
      ended = true
      trace.end({
        text: lastResult ? textOf(lastResult.result) : "",
        finishReason: lastResult?.result.finishReason ?? "other",
        toolCalls: lastResult?.calls ?? [],
        usage: sumTokenUsage(usages),
      })
    }

    try {
      for (let stepIndex = 0; ; stepIndex++) {
        yield { type: "step-start", stepIndex }
        const request: ModelRequest = {
          system,
          messages: conversation,
          tools: toolBox.isEmpty
            ? undefined
            : toolBox.tools.map(({ name, description, inputSchema }) => ({
                name,
                description,
                inputSchema,
              })),
          maxOutputTokens,
        }
        const stepTrace = trace.startStep(request)
        let result: ModelResult
        let checkedCalls: CheckedCall[]
        try {
          result = yield* this.streamStep(request, stepTrace)
          checkedCalls = await this.checkToolCalls(result, trace)
        } catch (error) {
          stepTrace.fail(error)
          throw error
        }
        const calls = checkedCalls.map((checked) => checked.call)
        stepTrace.end(result, calls)
        lastResult = { result, calls }
        usages.push(result.usage)
        leakedToolCalls.push(...result.leakedToolCalls)

        for (const call of calls) yield { type: "tool-call", call }
        const results = await Promise.all(
          checkedCalls.map((checked) => this.runToolCall(checked, trace)),
        )
        for (const result of results) {
          if (!result.isError) executedToolNames.add(result.toolName)
          yield { type: "tool-result", result }
        }
        yield { type: "step-end", stepIndex, usage: result.usage }

        steps.push({ text: textOf(result), toolNames: calls.map((call) => call.toolName) })
        conversation.push(...this.stepMessages(result, checkedCalls, results))
        if (calls.length === 0 || stopPolicy.shouldStop(steps)) {
          // The answer is out (the consumer read the last step's end): the
          // recovery does not delay it.
          if (leakedToolCallRecovery && leakedToolCalls.length > 0 && !toolBox.isEmpty) {
            await leakedToolCallRecovery.recover({
              leakedToolCalls,
              executedToolNames,
              toolBox,
              trace,
            })
          }
          endTrace()
          return { steps, usage: sumTokenUsage(usages), leakedToolCalls, executedToolNames }
        }
      }
    } catch (error) {
      ended = true
      trace.fail(error)
      throw error
    } finally {
      // The consumer stopped reading (the client left): the trace keeps what ended.
      if (!ended) endTrace()
    }
  }

  /** Streams one step's text, and returns the step's result. */
  private async *streamStep(
    request: ModelRequest,
    stepTrace: StepTrace,
  ): AsyncGenerator<TurnEvent, ModelResult> {
    let firstChunk = true
    for await (const event of this.options.gateway.streamStep(request)) {
      if (firstChunk) {
        firstChunk = false
        stepTrace.firstChunk()
      }
      if (event.type === "text") yield { type: "text", text: event.text }
      if (event.type === "finish") return event.result
    }
    throw new Error("The model's stream ended without a result")
  }

  private async checkToolCalls(result: ModelResult, trace: TurnTrace): Promise<CheckedCall[]> {
    const checkedCalls: CheckedCall[] = []
    for (const part of result.parts) {
      if (part.type !== "tool-call") continue
      checkedCalls.push(
        await this.checkToolCall({
          callId: part.callId,
          toolName: part.toolName,
          rawInput: part.rawInput,
          providerMetadata: part.providerMetadata,
          trace,
        }),
      )
    }
    return checkedCalls
  }

  /**
   * Reads a call's arguments with the tool's schema. Arguments that do not
   * fit are repaired once. The call is replayed to the model with the
   * arguments as read, or as an empty object when they are not one.
   */
  private async checkToolCall({
    callId,
    toolName,
    rawInput,
    providerMetadata,
    trace,
  }: {
    callId: string
    toolName: string
    rawInput: string
    providerMetadata?: AssistantPart["providerMetadata"]
    trace: TurnTrace
  }): Promise<CheckedCall> {
    const { toolBox, repair } = this.options
    const parsedJson = parseJson(rawInput)
    const replayedInput =
      parsedJson.success && typeof parsedJson.value === "object" ? parsedJson.value : {}
    const tool = toolBox.find(toolName)
    if (!tool) {
      const available = toolBox.isEmpty
        ? "No tools are available."
        : `Available tools: ${toolBox.names.join(", ")}.`
      return {
        call: { id: callId, toolName, input: replayedInput },
        providerMetadata,
        error: new Error(`Model tried to call unavailable tool '${toolName}'. ${available}`),
      }
    }

    const input = readInput(tool, rawInput)
    if (input.success) {
      return { call: { id: callId, toolName, input: input.value }, providerMetadata, tool }
    }
    if (repair) {
      const repaired = await repair.repair({ tool, rawInput, trace })
      const checked = repaired === undefined ? undefined : tool.inputSchema.parse(repaired)
      if (checked?.success) {
        return { call: { id: callId, toolName, input: checked.value }, providerMetadata, tool }
      }
    }
    return {
      call: { id: callId, toolName, input: replayedInput },
      providerMetadata,
      tool,
      error: new Error(`Invalid input for tool ${toolName}: ${input.error}`),
    }
  }

  /** Runs a checked call, inside its trace. A failure becomes the call's result. */
  private async runToolCall(checked: CheckedCall, trace: TurnTrace): Promise<ToolResult> {
    const { call } = checked
    const base = { callId: call.id, toolName: call.toolName }
    if (checked.error) return { ...base, output: checked.error, isError: true }
    const { tool } = checked
    try {
      const output = await trace.traceToolCall(call, () =>
        tool.execute(call.input, { callId: call.id }),
      )
      const modelOutput = tool.toModelOutput ? await tool.toModelOutput(output) : undefined
      return { ...base, output, isError: false, ...(modelOutput ? { modelOutput } : {}) }
    } catch (error) {
      return { ...base, output: error, isError: true }
    }
  }

  /**
   * What the step adds to the conversation: the model's answer, its text with
   * no empty part, and the results of its calls, in the order of the calls.
   */
  private stepMessages(
    result: ModelResult,
    checkedCalls: CheckedCall[],
    results: ToolResult[],
  ): Message[] {
    const callsById = new Map(checkedCalls.map((checked) => [checked.call.id, checked]))
    const parts: AssistantPart[] = []
    for (const part of result.parts) {
      if (part.type === "tool-call") {
        const checked = callsById.get(part.callId)
        if (checked) {
          parts.push({
            type: "tool-call",
            call: checked.call,
            providerMetadata: checked.providerMetadata,
          })
        }
      } else if (part.text !== "" || part.type === "reasoning") {
        parts.push({ type: part.type, text: part.text, providerMetadata: part.providerMetadata })
      }
    }
    const messages: Message[] = []
    if (parts.length > 0) messages.push({ role: "assistant", parts })
    if (results.length > 0) messages.push({ role: "tool", results })
    return messages
  }
}

function parseJson(text: string): { success: true; value: unknown } | { success: false } {
  try {
    return { success: true, value: JSON.parse(text) }
  } catch {
    return { success: false }
  }
}

/** A call's arguments read with the tool's schema. No argument at all reads as an empty object. */
function readInput(
  tool: Tool,
  rawInput: string,
): { success: true; value: unknown } | { success: false; error: string } {
  let value: unknown = {}
  if (rawInput.trim() !== "") {
    try {
      value = JSON.parse(rawInput)
    } catch (error) {
      return { success: false, error: `JSON parsing failed: ${errorMessage(error)}` }
    }
  }
  const parsed = tool.inputSchema.parse(value)
  return parsed.success
    ? { success: true, value: parsed.value }
    : { success: false, error: `Type validation failed: ${errorMessage(parsed.error)}` }
}
