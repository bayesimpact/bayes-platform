import type { AgentModel, AgentProvider } from "@bayes-platform/api-contracts"
import type { ZodType } from "zod"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type { Message, Tool } from "@/external/llm/harness"

/** One message of a conversation sent to a model. */
export type LLMChatMessage = Message

/** A JSON value, as a provider option holds it. */
export type JsonValue =
  | null
  | string
  | number
  | boolean
  | { [key: string]: JsonValue | undefined }
  | JsonValue[]

type MockModels = AgentModel._Mock

export type MockValue =
  | { type: "text"; value: string }
  | { type: "object"; value: unknown }
  | { type: "stream"; chunks: string[] }
  | { type: "toolCall"; toolName: string; input: unknown }
  // A production-shaped generation: text answer followed by a tool call in
  // the SAME generation (what Gemma emits for fire-and-forget tools).
  | { type: "textWithToolCall"; text: string; toolName: string; input: unknown }
  // A tool call whose arguments the model broke (invalid JSON): the provider
  // streams the arguments but never emits the call itself.
  | { type: "malformedToolCall"; toolName: string; rawInput: string }
  // A generation that fails at the provider (e.g. a 400 APICallError).
  | { type: "error"; error: Error }

/**
 * The call settings that vary by model, spread last into each AI SDK call:
 * the temperature, left out when the model must not receive one, and the
 * provider options keyed by provider (e.g. `vertex` for its thinking level),
 * left out when the model has none.
 */
export type SpecificProviderOptions = {
  temperature?: number
  providerOptions?: Record<string, Record<string, JsonValue>>
}

/**
 * The options an agent stores for its model (`agent_settings.provider_options`),
 * or the ones an internal call sets (e.g. `{ temperature: 0 }`). Merged over the
 * model's defaults and checked against the model's schema on every call.
 */
export type LLMModelOptions = Record<string, unknown>

export type LLMFeatures = {
  priorityCalls?: boolean
  flexWorkers?: boolean
}
export type BuildLLMConfigParams = {
  model: AgentSettings["model"]
  systemPrompt: string
  modelOptions?: AgentSettings["providerOptions"]
  tools?: Tool[]
  priorityCallsEnabled: boolean
  llmFeatures: LLMFeatures
  useExtendedTimeouts?: boolean
  isWorkerCall?: boolean
}
export type LLMConfig =
  | {
      model: MockModels
      modelOptions?: LLMModelOptions
      systemPrompt?: string
      tools?: Tool[]
      useExtendedTimeouts?: never
      serviceTier: never
      nbRetriesOnSpecificErrors?: number
      fallbackToStandardTier?: boolean
      forceNoRetry?: boolean
    }
  | {
      model: Exclude<string, MockModels>
      /** See {@link LLMModelOptions}. */
      modelOptions?: LLMModelOptions
      systemPrompt?: string
      /** The tools of the turn. Each tool's role says how its call weighs on the turn. */
      tools?: Tool[]
      /**
       * Opt in to the extended network timeouts on the underlying provider fetch
       * (see {@link AISDKVertexProvider}). Reserved for long-running calls such as
       * extraction agent runs; defaults to the provider's standard timeouts.
       */
      useExtendedTimeouts?: boolean
      serviceTier: LLMServiceTier
      /**
       * Retries on the errors worth retrying (a 429, a timeout), managed by the
       * provider instead of the AI SDK. 0 or unset: the AI SDK's own retries.
       */
      nbRetriesOnSpecificErrors?: number
      /** A flex call with no capacity left after its retries runs once on the standard tier. */
      fallbackToStandardTier?: boolean
      /** Turns the AI SDK's own retries off (the standard-tier fallback is one attempt). */
      forceNoRetry?: boolean
    }
export type LLMServiceTier = "priority" | "flex" | undefined
/** What the provider says of itself, sent under `provider.*`. */
export type ProviderMetadata = {
  name?: AgentProvider
  /** Google Cloud project of the Vertex endpoints. */
  project?: string
  /** Region of the provider's endpoint, when it does not depend on the model. */
  location?: string
}

/** What the model and the call's settings say of the call, sent under `model.*`. */
export type ModelMetadata = {
  name?: string
  /** Region the model runs in, when the provider routes by model. */
  location?: string
  thinkingLevel?: string
  serviceTier?: string
}

type AgentTelemetry = {
  name?: string
  revision?: number
  type?: string
  /** Set on a run that calls sub-agents, and on the sub-agent runs. */
  class?: "parent-agent" | "sub-agent"
  model?: string
  /** The agent that called this sub-agent, and the trace of its run. */
  parent?: { name?: string; revision?: number; type?: string; trace?: string }
}

/**
 * What the caller adds about the call, under `agent.*`, `tool.*`, `run.*` and `test.*`: each
 * sub-object gives its name as the prefix of its keys.
 */
export type AdditionalMetadata = {
  agent?: AgentTelemetry
  tool?: { name?: string }
  /** The batch job an extraction runs for, e.g. "agent-csv-extraction-run". */
  run?: { tag?: string }
  test?: { name?: string; case?: string }
  environment?: string
}

/**
 * All the metadata of a call, nested by level. `telemetrySpanAttributes` turns it into span
 * attributes, the path of each value in dot case as its key (`model.thinking.level`).
 */
export type TelemetryMetadata = {
  provider?: ProviderMetadata
  model?: ModelMetadata
} & AdditionalMetadata

export type LLMCallContext = (
  | {
      evaluationReportId?: never
      agentSessionId: string
      currentTurn: number
    }
  | {
      evaluationReportId: string
      agentSessionId?: never
      currentTurn?: never
    }
) & {
  traceId: string
  organizationId: string
  agentId: string
  revision: number
  projectId: string
  /**
   * Session of the parent run, set by sub-agents so their dedicated traces link
   * back to it.
   */
  parentSessionId?: string
  /**
   * Labels the spans of a call that is not the answering loop of the turn
   * (e.g. the post-turn classification), so traces read
   * "Turn #4 · classification" instead of a second bare "Turn #4".
   */
  spanLabel?: string
  /**
   * The assistant message the call belongs to, when there is one (the answer of
   * a turn, or a sub-agent's message). Set so the token metering can attribute
   * the usage to a stored message; null/absent for a standalone call.
   */
  agentMessageId?: string
  /**
   * The conversation keeps counters only: the call puts no text of it in the
   * traces nor in the logs. Set from the session row, and carried by every
   * side call of the turn (classification, consolidation, sub-agents).
   */
  countersOnly?: boolean
}

export interface LLMProvider {
  getAgentProvider(): AgentProvider
  /** The schema of a model's options, checked on every call. */
  getModelOptionsSchema(agentModel: AgentModel): ZodType<SpecificProviderOptions>
  /** A model's options when the call sets none. */
  getModelOptions(agentModel: AgentModel): SpecificProviderOptions
  /**
   * The options of an internal call that wants a steady answer (turn classification, the
   * evaluation judge), as a model takes them: a temperature of 0, or nothing for a model
   * that must run on its default temperature.
   */
  getInternalCallModelOptions(agentModel: AgentModel): LLMModelOptions
  /** What the catalog says of a model (retirement, data residency). */
  getModelInfos(agentModel: AgentModel): {
    deprecation?: { deprecatedOn: string; recommendedReplacement: AgentModel }
    servedOutsideEu?: boolean
  }
  streamChatResponse({
    messages,
    config,
    callContext,
    additionalMetadata,
  }: {
    messages: LLMChatMessage[]
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): AsyncGenerator<string, void, unknown>

  generateText({
    prompt,
    config,
    callContext,
    additionalMetadata,
  }: {
    prompt: string
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): Promise<string>

  generateStructuredOutput(params: {
    message: LLMChatMessage
    schema: Record<string, unknown>
    config: LLMConfig
    callContext: LLMCallContext
    additionalMetadata: AdditionalMetadata
  }): Promise<Record<string, unknown>>
}
export interface LLMFile {
  type: "file" | "image"
  name: string
  content: NonSharedBuffer
  mediaType: string
}
