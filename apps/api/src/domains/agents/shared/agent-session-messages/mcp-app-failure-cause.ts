/** The message of the log line a report writes: what to search the logs for. */
export const MCP_APP_FAILURE_LOG_MESSAGE = "MCP App card failed to render"

/** What a browser saw when the card of an MCP App could not render. */
export type McpAppFailureSignals = {
  toolCallId: string
  /** How far the app got: see `McpAppFailureStep` of `@bayes-platform/mcp-app-host`. */
  step: "configuration" | "sandbox" | "app"
  /** What answered at the sandbox origin, when the browser asked it. */
  probe?: "sandbox_page" | "other_answer" | "no_answer"
  isOnline: boolean
  sandboxOrigin?: string
}

/**
 * Why a card probably failed, worked out from the signals of one browser:
 * - `unexpected_answer`: something answered at the sandbox origin that is not the sandbox page
 *   the browser may read. Most often the block page of a proxy. Also our own deployment when
 *   it answers an error there, or serves the page with no `Access-Control-Allow-Origin`: ask
 *   the origin for its page from outside before the network takes the blame;
 * - `domain_unreachable`: nothing answered at the sandbox origin while the browser was online: a
 *   DNS filter, a firewall, a proxy that cuts the connection, or a browser extension. One
 *   browser cannot tell them apart: many people of one organization point to its network, one
 *   person alone to their machine;
 * - `offline`: the browser was offline;
 * - `app_failure`: the sandbox ran and the app did not finish its handshake, so the app or its
 *   MCP server is at fault;
 * - `configuration`: the install's sandbox origin cannot be used;
 * - `frame_not_loaded`: the sandbox origin serves its page to the browser, and the page did not
 *   run in its frame. The network lets the origin through: something stops the page in a frame
 *   (a proxy or an extension that forbids framing), or it took too long to load;
 * - `unknown`: the sandbox page did not run in its frame, and the browser asked no origin, so
 *   nothing says why.
 *
 * It is a guess, and reads as one: the signals are logged beside it.
 */
export type McpAppFailureCause =
  | "unexpected_answer"
  | "domain_unreachable"
  | "offline"
  | "app_failure"
  | "configuration"
  | "frame_not_loaded"
  | "unknown"

export function mcpAppFailureCauseOf(
  signals: Pick<McpAppFailureSignals, "step" | "probe" | "isOnline">,
): McpAppFailureCause {
  if (signals.step === "configuration") return "configuration"
  if (signals.step === "app") return "app_failure"
  if (!signals.isOnline) return "offline"
  if (signals.probe === "other_answer") return "unexpected_answer"
  if (signals.probe === "no_answer") return "domain_unreachable"
  if (signals.probe === "sandbox_page") return "frame_not_loaded"
  return "unknown"
}

/** A message as the log line reads it: its tool calls. */
type MessageWithToolCalls = {
  id: string
  toolCalls?: { id: string; name: string; mcpApp?: { mcpServerId?: string | null } | null }[] | null
}

/**
 * The log line of a report: the probable cause, the signals as the browser sent them, and where
 * it happened. The tool and its MCP server come from the conversation, where the tool call is
 * looked up, never from the browser. A call the conversation does not hold is logged all the
 * same, with `isKnownToolCall: false`: the report is about the browser's network before it is
 * about one card, and the line says the browser made the call up.
 */
export function mcpAppFailureLogOf({
  signals,
  messages,
  ...context
}: {
  signals: McpAppFailureSignals
  messages: MessageWithToolCalls[]
  organizationId: string
  projectId: string
  agentId: string
  sessionId: string
  sessionType: string
  userId: string
}) {
  const message = messages.find((candidate) =>
    candidate.toolCalls?.some((toolCall) => toolCall.id === signals.toolCallId),
  )
  const toolCall = message?.toolCalls?.find((candidate) => candidate.id === signals.toolCallId)
  return {
    cause: mcpAppFailureCauseOf(signals),
    step: signals.step,
    probe: signals.probe ?? null,
    isOnline: signals.isOnline,
    sandboxOrigin: signals.sandboxOrigin ?? null,
    ...context,
    toolCallId: signals.toolCallId,
    isKnownToolCall: toolCall !== undefined,
    agentMessageId: message?.id ?? null,
    toolName: toolCall?.name ?? null,
    mcpServerId: toolCall?.mcpApp?.mcpServerId ?? null,
  }
}
