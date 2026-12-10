/**
 * Public chat API contract: the DTOs served under `PUBLIC_PATH_PREFIX`.
 *
 * This file is self-contained on purpose. The public copies below restate the
 * shared shapes they mirror, and `PublicContractPins` fails `typecheck` when a
 * shared type drifts from its public copy. A failure here means a shared type
 * change altered the public contract: follow `docs/public-api-contract.md`
 * (maintainer go, version bump, documentation) before updating the copy.
 */
import type {
  AgentSessionMcpAppDto,
  AgentSessionMcpAppHtmlDto,
  AgentSessionToolCallDto,
  McpAppCspDto,
  StreamEventPayload,
  ToolName,
} from "../agents/shared/agent-session-messages/agent-session-messages.dto"
import type { TimeType } from "../generic"
import type { Assert, Equals } from "../internal/type-equality"
import type { PUBLIC_API_MAJOR } from "./public-chat.version"

/** Returned by the public config route: branding only, no secrets. */
export type EmbedPublicConfigDto = {
  agentName: string
  title: string | null
  logoUrl: string | null
  primaryColor: string | null
  bannerText: string | null
}

/**
 * Config served on the unprefixed paths (`/public/agents/...`), which predate versioning.
 * Snippets deployed against them never received `bannerText`, so it is not added there.
 * Retired with those paths once the last integrator moves to v1.
 */
export type LegacyEmbedPublicConfigDto = {
  agentName: string
  title: string | null
  logoUrl: string | null
  primaryColor: string | null
}

/** Name of a tool the agent ran: a built-in tool or any MCP tool name. */
export type PublicToolName = ToolName | (string & {})

/** MCP App card pointer attached to a tool call. `html` is never present on session messages. */
export type PublicMcpAppDto = {
  mcpServerId: string
  resourceUri: string
  html?: string
}

export type PublicToolCallDto = {
  id: string
  name: PublicToolName
  arguments: Record<string, unknown>
  /** Raw MCP tool result (`content`, `structuredContent`, `_meta`) when an MCP App is rendered. */
  result?: unknown
  mcpApp?: PublicMcpAppDto
}

/**
 * Domains an MCP App declares in its resource metadata (`_meta.ui.csp`). The client builds
 * the card's Content Security Policy from them.
 */
export type PublicMcpAppCspDto = {
  connectDomains?: string[]
  resourceDomains?: string[]
  frameDomains?: string[]
  baseUriDomains?: string[]
}

/** Current HTML of one MCP App card, served by the `mcp-app-html` route. */
export type PublicMcpAppHtmlDto = {
  mcpServerId: string
  resourceUri: string
  html: string
  /** Absent when the app declares no domain: the strictest policy applies. */
  csp?: PublicMcpAppCspDto
}

export type PublicSessionMessageDto = {
  id: string
  role: "user" | "assistant" | "tool"
  content: string
  status?: "streaming" | "completed" | "aborted" | "error"
  createdAt: TimeType
  /**
   * Present when the turn ran tools. MCP Apps carry their `ui://` card pointer; the card HTML
   * is served by the `mcp-app-html` route.
   */
  toolCalls?: PublicToolCallDto[]
}

export type PublicAgentSessionDto = {
  id: string
  agentId: string
  messages: PublicSessionMessageDto[]
  createdAt: TimeType
}

export type CreatePublicSessionRequestDto = {
  externalVisitorId?: string
  /**
   * Values of the {{variables}} declared in the agent's instructions. A declared
   * variable without a value here falls back to the default set on the agent's
   * (published) settings; with neither, the session is refused with a 400 whose
   * body carries `code: "MISSING_PROMPT_VARIABLES"` and the `missing` list.
   */
  variables?: Record<string, string>
  /**
   * The page's language ("en", "fr", "fr-CG"…), since 1.8. The session opens with the agent's
   * greeting for that locale when it has one ("fr-CG" falls back to "fr"), else with its greeting.
   */
  locale?: string
}

export type CreatePublicSessionResponseDto = {
  sessionId: string
  sessionToken: string
}

/**
 * Payload of the stream routes: the JSON body of `streamReply`, or URL-encoded in the `q`
 * query parameter of the deprecated `streamMessages`.
 */
export type PublicChatStreamRequestDto = {
  content: string
  /**
   * `inline` keeps the citation markers (`[c1]`, `[c1, c3]`) in the streamed text and in
   * `end.fullContent`; each chunk of the `sources` tool call carries the matching `alias`.
   * Omitted: markers are removed, as before. The stored message never holds markers.
   */
  citations?: "inline"
}

/** One server-sent event of the stream route, JSON-encoded in a `data:` line. */
export type PublicStreamEventPayload =
  | { type: "start"; messageId: string }
  | { type: "chunk"; content: string; messageId: string }
  | { type: "notify_client"; toolName: PublicToolName }
  | { type: "end"; messageId: string; fullContent: string }
  | { type: "error"; messageId: string; error: string }

/**
 * Pins the public copies to the shared types they mirror. Do not edit a pin to make
 * it compile: apply `docs/public-api-contract.md` instead.
 */
export type PublicContractPins = [
  Assert<Equals<PublicMcpAppDto, AgentSessionMcpAppDto>>,
  Assert<Equals<PublicToolCallDto, AgentSessionToolCallDto>>,
  Assert<Equals<PublicMcpAppCspDto, McpAppCspDto>>,
  Assert<Equals<PublicMcpAppHtmlDto, AgentSessionMcpAppHtmlDto>>,
  Assert<Equals<PublicStreamEventPayload, StreamEventPayload>>,
  Assert<Equals<typeof PUBLIC_API_MAJOR, "v1">>,
]
