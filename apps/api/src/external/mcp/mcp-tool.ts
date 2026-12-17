import type { CallToolResult, Tool as ListedTool } from "@modelcontextprotocol/client"
import {
  ObjectSchema,
  type Tool,
  type ToolContentPart,
  type ToolModelOutput,
} from "@/external/llm/harness"

/** A tool of an MCP server, as the model calls it. Keeps the `_meta` the server declared (MCP Apps). */
export type McpTool = Tool<Record<string, unknown>, CallToolResult> & {
  readonly _meta?: Record<string, unknown>
}

/**
 * The content parts of an MCP result as the model reads them: text and images
 * as such, any other part as its JSON. A result without content is sent as JSON.
 */
export function mcpResultForModel(result: CallToolResult): ToolModelOutput {
  if (!Array.isArray(result.content)) return { type: "json", value: result }
  return {
    type: "content",
    value: result.content.map((part): ToolContentPart => {
      if (part.type === "text") return { type: "text", text: part.text }
      if (part.type === "image") {
        return { type: "image-data", data: part.data, mediaType: part.mimeType }
      }
      return { type: "text", text: JSON.stringify(part) }
    }),
  }
}

/**
 * The tool of a listed MCP tool. Its input schema is sent as the server
 * declared it, closed to other properties. A result the server flags as an
 * error (`isError`) goes back to the model as is, for it to read.
 */
export function mcpTool(
  listedTool: ListedTool,
  callTool: (name: string, input: Record<string, unknown>) => Promise<CallToolResult>,
): McpTool {
  return {
    name: listedTool.name,
    role: "roundTrip",
    description: listedTool.description ?? "",
    inputSchema: ObjectSchema.json({
      ...listedTool.inputSchema,
      properties: listedTool.inputSchema.properties ?? {},
      additionalProperties: false,
    }) as ObjectSchema<Record<string, unknown>>,
    execute: (input) => callTool(listedTool.name, input),
    toModelOutput: mcpResultForModel,
    ...(listedTool._meta ? { _meta: listedTool._meta } : {}),
  }
}
