import type { Message, ToolCall } from "./message"
import type { ModelRequest, ModelResult, ObjectResult } from "./model-gateway"
import type { TokenUsage } from "./token-usage"

/** How a turn ended, for its trace. */
export type TurnSummary = {
  /** The text of the last step. */
  text: string
  finishReason: ModelResult["finishReason"]
  /** The calls of the last step. */
  toolCalls: ToolCall[]
  usage: TokenUsage
}

/** The trace of one step: one call to the model. */
export interface StepTrace {
  /** The model sent its first part. */
  firstChunk(): void
  end(result: ModelResult, toolCalls: ToolCall[]): void
  fail(error: unknown): void
}

/** The trace of one turn: its steps, its tool calls and the calls made on the side. */
export interface TurnTrace {
  startStep(request: ModelRequest): StepTrace
  /** Runs a tool call inside its trace: what the tool traces itself hangs under it. */
  traceToolCall<T>(call: ToolCall, run: () => Promise<T>): Promise<T>
  /**
   * Traces a call made on the side of the turn (the repair of a tool call's
   * arguments, the recovery of a leaked call). `label` names it in the trace.
   */
  traceSideCall<Value>(
    label: Record<string, string>,
    request: ModelRequest,
    run: () => Promise<ObjectResult<Value>>,
  ): Promise<ObjectResult<Value>>
  end(summary: TurnSummary): void
  fail(error: unknown): void
}

/** Opens the trace of a turn. */
export interface TurnTracer {
  startTurn(prompt: { system?: string; messages: readonly Message[] }): TurnTrace
}

const noopStep: StepTrace = {
  firstChunk: () => {},
  end: () => {},
  fail: () => {},
}

const noopTurn: TurnTrace = {
  startStep: () => noopStep,
  traceToolCall: (_call, run) => run(),
  traceSideCall: (_label, _request, run) => run(),
  end: () => {},
  fail: () => {},
}

/** Traces nothing. */
export class NoopTurnTracer implements TurnTracer {
  startTurn(): TurnTrace {
    return noopTurn
  }
}
