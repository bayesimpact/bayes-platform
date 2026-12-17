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
 * - `proxy_interception`: something answered in place of the sandbox page, as a proxy does for
 *   a domain it blocks;
 * - `domain_unreachable`: nothing answered at the sandbox origin while the browser was online: a
 *   DNS filter, a firewall, a proxy that cuts the connection, or a browser extension. One
 *   browser cannot tell them apart: many people of one organization point to its network, one
 *   person alone to their machine;
 * - `offline`: the browser was offline;
 * - `app_failure`: the sandbox ran and the app did not finish its handshake, so the app or its
 *   MCP server is at fault;
 * - `configuration`: the install's sandbox origin cannot be used;
 * - `unknown`: the sandbox page did not run in its frame, and the signals do not say why.
 *
 * It is a guess, and reads as one: the signals are logged beside it.
 */
export type McpAppFailureCause =
  | "proxy_interception"
  | "domain_unreachable"
  | "offline"
  | "app_failure"
  | "configuration"
  | "unknown"

export function mcpAppFailureCauseOf(
  signals: Pick<McpAppFailureSignals, "step" | "probe" | "isOnline">,
): McpAppFailureCause {
  if (signals.step === "configuration") return "configuration"
  if (signals.step === "app") return "app_failure"
  if (!signals.isOnline) return "offline"
  if (signals.probe === "other_answer") return "proxy_interception"
  if (signals.probe === "no_answer") return "domain_unreachable"
  return "unknown"
}
