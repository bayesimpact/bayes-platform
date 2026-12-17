import type { ModelMessage, ToolSet } from "ai"
import type { ZodType } from "zod"
import {
  type AssistantPart,
  type Attachment,
  type JsonSchema,
  type Message,
  ObjectSchema,
  type Tool,
  type ToolModelOutput,
  type ToolRole,
} from "@/external/llm/harness"

/**
 * Until the domain declares harness tools itself (step 6 of the harness
 * plan), the tools of an agent still come as an AI SDK `ToolSet` and its
 * conversation as AI SDK `ModelMessage`s. These adapters turn them into the
 * harness's types.
 */

type ToolSetTool = ToolSet[string]

function isZodSchema(schema: unknown): schema is ZodType {
  return (
    typeof schema === "object" &&
    schema !== null &&
    typeof (schema as { safeParse?: unknown }).safeParse === "function"
  )
}

/**
 * A tool's input schema: zod as is, anything else (an MCP tool's
 * `jsonSchema(...)`, a lazy schema) as the JSON Schema it holds.
 */
function inputSchemaOf(toolName: string, tool: ToolSetTool): ObjectSchema {
  const inputSchema: unknown = tool.inputSchema
  if (isZodSchema(inputSchema)) return ObjectSchema.zod(inputSchema)
  const schema = typeof inputSchema === "function" ? inputSchema() : inputSchema
  const jsonSchema = (schema as { jsonSchema?: unknown } | undefined)?.jsonSchema
  if (typeof jsonSchema !== "object" || jsonSchema === null || "then" in jsonSchema) {
    throw new Error(`The input schema of tool "${toolName}" holds no JSON Schema`)
  }
  return ObjectSchema.json(jsonSchema as JsonSchema)
}

function roleOf(
  toolName: string,
  { fireAndForgetToolNames = [], terminalToolNames = [] }: ToolRoleNames,
): ToolRole {
  if (terminalToolNames.includes(toolName)) return "terminal"
  if (fireAndForgetToolNames.includes(toolName)) return "fireAndForget"
  return "roundTrip"
}

type ToolRoleNames = { fireAndForgetToolNames?: string[]; terminalToolNames?: string[] }

/**
 * The harness tools of a `ToolSet`. A tool without `execute` is left out:
 * the platform declares none (the AI SDK would end the turn on its call).
 */
export function toolsFromToolSet(tools: ToolSet | undefined, roleNames: ToolRoleNames): Tool[] {
  return Object.entries(tools ?? {}).flatMap(([toolName, tool]): Tool[] => {
    const execute = tool.execute
    if (!execute) return []
    const toModelOutput = tool.toModelOutput
    return [
      {
        name: toolName,
        role: roleOf(toolName, roleNames),
        description: tool.description ?? "",
        inputSchema: inputSchemaOf(toolName, tool),
        execute: (input, { callId }) =>
          Promise.resolve(execute.call(tool, input, { toolCallId: callId, messages: [] })),
        ...(toModelOutput
          ? {
              toModelOutput: async (output: unknown) =>
                (await toModelOutput.call(tool, {
                  toolCallId: "",
                  input: undefined,
                  output,
                })) as ToolModelOutput,
            }
          : {}),
      },
    ]
  })
}

type DataContent = URL | string | Uint8Array | ArrayBuffer | Buffer

/** A part's data: a URL, or bytes (a base64 string is decoded). */
function toAttachmentData(data: DataContent): URL | Uint8Array {
  if (data instanceof URL) return data
  if (typeof data === "string") {
    if (/^(https?|gs|data):/.test(data)) return new URL(data)
    return new Uint8Array(Buffer.from(data, "base64"))
  }
  if (data instanceof Uint8Array) return data
  return new Uint8Array(data)
}

function userMessageOf(content: Exclude<ModelMessage["content"], string>): Message {
  const texts: string[] = []
  const attachments: Attachment[] = []
  for (const part of content) {
    switch (part.type) {
      case "text":
        texts.push(part.text)
        break
      case "image":
        attachments.push({
          type: "image",
          data: toAttachmentData(part.image as DataContent),
          mediaType: part.mediaType,
        })
        break
      case "file":
        attachments.push({
          type: "file",
          data: toAttachmentData(part.data as DataContent),
          mediaType: part.mediaType,
          filename: part.filename,
        })
        break
      default:
        throw new Error(`A user message cannot hold a ${part.type} part`)
    }
  }
  return { role: "user", text: texts.join("\n"), attachments }
}

function assistantMessageOf(content: Exclude<ModelMessage["content"], string>): Message {
  const parts = content.map((part): AssistantPart => {
    switch (part.type) {
      case "text":
        return { type: "text", text: part.text }
      case "reasoning":
        return { type: "reasoning", text: part.text }
      case "tool-call":
        return {
          type: "tool-call",
          call: { id: part.toolCallId, toolName: part.toolName, input: part.input },
        }
      default:
        throw new Error(`An assistant message cannot hold a ${part.type} part`)
    }
  })
  return { role: "assistant", parts }
}

/**
 * The conversation of a turn, without its system messages (the system prompt
 * goes apart). As before, any message that is not the assistant's is sent as
 * the user's.
 */
export function messagesFromModelMessages(messages: readonly ModelMessage[]): Message[] {
  return messages
    .filter((message) => message.role !== "system")
    .map((message): Message => {
      if (message.role === "assistant") {
        return typeof message.content === "string"
          ? { role: "assistant", parts: [{ type: "text", text: message.content }] }
          : assistantMessageOf(message.content)
      }
      return typeof message.content === "string"
        ? { role: "user", text: message.content, attachments: [] }
        : userMessageOf(message.content)
    })
}
