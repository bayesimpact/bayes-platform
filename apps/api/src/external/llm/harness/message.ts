/**
 * A file sent to the model with a user message, by URL. The gateway downloads
 * it when the model does not read that URL itself.
 */
export type Attachment =
  | {
      type: "image"
      url: URL
      /** Read from the URL when absent. */
      mediaType?: string
    }
  | {
      type: "file"
      url: URL
      mediaType: string
      filename?: string
    }

/** A call the model asked for, with its arguments as the model wrote them. */
export type ToolCall = {
  id: string
  toolName: string
  input: unknown
}

/** What a tool returned, or the error it failed with, sent back to the model. */
export type ToolResult = {
  callId: string
  toolName: string
  output: unknown
  /** True when `output` is an error message rather than the tool's result. */
  isError: boolean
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
