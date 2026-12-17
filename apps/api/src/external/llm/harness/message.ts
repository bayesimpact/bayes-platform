/**
 * A file sent to the model with a user message: its URL, or its bytes. The
 * gateway downloads a URL the model does not read itself.
 */
export type Attachment =
  | {
      type: "image"
      data: URL | Uint8Array
      /** Read from the file when absent. */
      mediaType?: string
    }
  | {
      type: "file"
      data: URL | Uint8Array
      mediaType: string
      filename?: string
    }

/** A call the model asked for, with its arguments as the model wrote them. */
export type ToolCall = {
  id: string
  toolName: string
  input: unknown
}

/** One part of a tool's output that the model reads as content. */
export type ToolContentPart =
  | { type: "text"; text: string }
  | { type: "image-data"; data: string; mediaType: string }
  | { type: "file-data"; data: string; mediaType: string; filename?: string }

/**
 * A tool's output as the model reads it, when the tool shapes it itself (an
 * MCP tool sends its content parts). Otherwise the output is sent as its text,
 * or as JSON.
 */
export type ToolModelOutput =
  | { type: "text"; value: string }
  | { type: "json"; value: unknown }
  | { type: "content"; value: ToolContentPart[] }

/** What a tool returned, or the error it failed with, sent back to the model. */
export type ToolResult = {
  callId: string
  toolName: string
  output: unknown
  /** True when `output` is the error the call failed with rather than the tool's result. */
  isError: boolean
  /** The output as the tool shaped it for the model. Absent for an error. */
  modelOutput?: ToolModelOutput
}

export type SystemMessage = {
  role: "system"
  text: string
}

export type UserMessage = {
  role: "user"
  text: string
  attachments: Attachment[]
}

/**
 * What a provider attaches to a part of the model's answer and needs back when
 * the part is replayed (the thought signature of Gemini 3, the signature of a
 * Claude thought). Opaque: replayed as is.
 */
export type ProviderMetadata = Record<string, Record<string, unknown>>

export type AssistantPart =
  | { type: "text"; text: string; providerMetadata?: ProviderMetadata }
  | { type: "reasoning"; text: string; providerMetadata?: ProviderMetadata }
  | { type: "tool-call"; call: ToolCall; providerMetadata?: ProviderMetadata }

/** What the model answered, its parts in the order it wrote them. */
export type AssistantMessage = {
  role: "assistant"
  parts: AssistantPart[]
}

/** The results of the tool calls of the assistant message before it. */
export type ToolResultsMessage = {
  role: "tool"
  results: ToolResult[]
}

/** One message of the conversation sent to the model. */
export type Message = SystemMessage | UserMessage | AssistantMessage | ToolResultsMessage

export function systemMessage(text: string): SystemMessage {
  return { role: "system", text }
}

export function userMessage(text: string, attachments: Attachment[] = []): UserMessage {
  return { role: "user", text, attachments }
}

/** An answer of the model that holds only its text (a stored message replayed). */
export function assistantMessage(text: string): AssistantMessage {
  return { role: "assistant", parts: [{ type: "text", text }] }
}

/** The text of a message: the text parts of an answer joined, nothing for tool results. */
export function messageText(message: Message): string {
  switch (message.role) {
    case "system":
    case "user":
      return message.text
    case "assistant":
      return message.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("")
    case "tool":
      return ""
  }
}
