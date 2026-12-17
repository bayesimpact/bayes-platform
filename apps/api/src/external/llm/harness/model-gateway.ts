import type { LeakedToolCall } from "./leaked-tool-call-detector"
import type { Message, ProviderMetadata } from "./message"
import type { ObjectSchema } from "./object-schema"
import type { TokenUsage } from "./token-usage"
import type { ToolDefinition } from "./tool"

/** Why the model stopped writing. */
export type FinishReason = "stop" | "length" | "content-filter" | "tool-calls" | "error" | "other"

/** One call to the model. */
export type ModelRequest = {
  system?: string
  messages: readonly Message[]
  /** The tools the model may call. */
  tools?: readonly ToolDefinition[]
  /** The most tokens the model may write, reasoning included. */
  maxOutputTokens?: number
}

/**
 * A part of what the model wrote, cleaned of the tokens it leaks (see
 * `OutputSanitizer`). A tool call keeps its arguments as the model wrote them:
 * reading them is the caller's job, which can repair them.
 */
export type ModelOutputPart =
  | { type: "text"; text: string; providerMetadata?: ProviderMetadata }
  | { type: "reasoning"; text: string; providerMetadata?: ProviderMetadata }
  | {
      type: "tool-call"
      callId: string
      toolName: string
      rawInput: string
      providerMetadata?: ProviderMetadata
    }

/** The exchange with the provider as it went on the wire, for the traces. */
export type RawExchange = {
  /** The request body. */
  request?: string
  /** The response body, or the stream chunks with each run of deltas joined. */
  response: string
  /** The text of the response once cleaned, when the cleaning changed it. */
  strippedResponse?: string
}

/** What one call to the model gave. */
export type ModelResult = {
  /** The parts, in the order the model wrote them. */
  parts: ModelOutputPart[]
  usage: TokenUsage
  finishReason: FinishReason
  raw: RawExchange
  /** The tool calls the model wrote in its text instead of calling them: none ran. */
  leakedToolCalls: LeakedToolCall[]
  /**
   * The names of the tool calls the provider dropped because their arguments
   * never became valid JSON, and that the gateway emitted anyway.
   */
  recoveredUnfinishedToolCalls: string[]
  /** What the provider says of its response, when it says it. */
  response: ModelResponseInfo
}

export type ModelResponseInfo = {
  id?: string
  /** The model that answered, which can be more precise than the one asked for. */
  modelId?: string
  timestamp?: Date
}

/** What a streamed call gives, as it comes. The last event is always `finish`. */
export type ModelStreamEvent =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "tool-call"; callId: string; toolName: string; rawInput: string }
  | { type: "finish"; result: ModelResult }

/** A structured output: the object the model wrote, checked against the schema. */
export type ObjectResult<Value> = {
  /** What the model wrote, before it was parsed. */
  text: string
  response: ModelResponseInfo
  object: Value
  usage: TokenUsage
  raw: RawExchange
}

/**
 * The harness's way to the models. One gateway serves one model, with the
 * settings of the call (options, service tier) and the retries that go with it.
 */
export interface ModelGateway {
  /** Streams one step: one call to the model. */
  streamStep(request: ModelRequest): AsyncIterable<ModelStreamEvent>
  /** One call to the model, answered at once. */
  generate(request: ModelRequest): Promise<ModelResult>
  /**
   * One call that asks the model for an object fitting `schema`.
   * Throws a `StructuredOutputError` when the answer is not such an object.
   */
  generateObject<Value>(
    request: ModelRequest & { schema: ObjectSchema<Value> },
  ): Promise<ObjectResult<Value>>
}
