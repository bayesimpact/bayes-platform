import type { ToolCall, ToolResult } from "./message"
import type { TokenUsage } from "./token-usage"

/**
 * What happens during a turn, in order. A turn is one or more steps, and a
 * step is one call to the model: it writes text, asks for tool calls, or both.
 * The tools run between two steps.
 */
export type TurnEvent =
  | { type: "step-start"; stepIndex: number }
  | { type: "text"; text: string }
  | { type: "tool-call"; call: ToolCall }
  | { type: "tool-result"; result: ToolResult }
  | { type: "step-end"; stepIndex: number; usage: TokenUsage }
