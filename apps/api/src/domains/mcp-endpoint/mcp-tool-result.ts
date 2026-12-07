import type { CallToolResult } from "@modelcontextprotocol/server"
import type { McpResult } from "./mcp-agent-tools.service"

export function toolResult<Value, Output extends Record<string, unknown>>(
  result: McpResult<Value>,
  toOutput: (value: Value) => Output,
): CallToolResult {
  if (!result.ok) return { isError: true, content: [{ type: "text", text: result.error }] }
  return structuredResult(toOutput(result.value))
}

export function structuredResult<T extends Record<string, unknown>>(output: T): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(output) }],
    structuredContent: output,
  }
}
