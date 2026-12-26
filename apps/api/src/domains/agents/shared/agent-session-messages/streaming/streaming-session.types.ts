import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { Agent } from "@/domains/agents/agent.entity"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type { ConversationAgentSession } from "../../../conversation-agent-sessions/conversation-agent-session.entity"
import type { AgentMessage } from "../agent-message.entity"
import type { TurnDocumentTagFilter } from "./document-tag-filter"
import type { ToolExecutionLog } from "./tools/tool-execution-log"

/**
 * Minimal session context for public/anonymous sessions that have no
 * corresponding ConversationAgentSession row.
 */
export type PublicStreamingSessionProxy = {
  /**
   * Whether the session has a row the forms can attach to. True for public
   * (embed) sessions, false for evaluation runs, which supply a separate form store.
   */
  persistsForms: boolean
  id: string
  traceId: string
  organizationId: string
  /**
   * Identifier the embedding page attached to this session (for France
   * Travail: the "identifiant DE"). Forwarded to MCP servers as context.
   */
  externalVisitorId?: string | null
  messages: AgentMessage[]
  /**
   * Values of the {{variables}} resolved at session creation (the
   * public_agent_session row), substituted into the prompt of every turn.
   */
  variables?: Record<string, string> | null
  /**
   * Defaults of the agent's published settings, re-read for the turn: they force
   * a value into a variable the agent declared after the session was created.
   */
  variableDefaults?: Record<string, string> | null
  /** The conversation keeps counters only: no text of it in the traces nor in the logs. */
  countersOnly?: boolean
}

export type StreamingSession = ConversationAgentSession | PublicStreamingSessionProxy

/** Whether the fillForm tool can store a form for this session (see {@link PublicStreamingSessionProxy.persistsForms}). */
export function sessionPersistsForms(session: StreamingSession): boolean {
  return "persistsForms" in session ? session.persistsForms : true
}

/** Only a public session can keep counters only: a signed-in person's conversation is kept. */
export function sessionKeepsCountersOnly(session: StreamingSession): boolean {
  return "countersOnly" in session && session.countersOnly === true
}

export type AgentSessionScope = {
  /** The document tag filter of the turn (document-tag-filter.ts). Undefined: the agent has none. */
  documentTagFilter?: TurnDocumentTagFilter
  agent: Agent
  agentSettings: AgentSettings
  session: StreamingSession
  connectScope: RequiredConnectScope
  /**
   * Set when `agent` is a sub-agent answering as the session's active agent
   * (handoff mode): it gets the concludeHandoff tool and a hand-over section
   * in its prompt, and none of its own handoff links.
   */
  handoff?: { parentAgent: Agent }
}

/**
 * Tool-execution log callback. May persist the tool call and notify the SSE
 * client — tools MUST await it so persistence and notify events complete
 * before the step (and therefore the stream) ends.
 */
export type OnExecute = (toolExecution: ToolExecutionLog) => void | Promise<void>
