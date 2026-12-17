import { MCP_APP_FRAME_SANDBOX, type McpAppCsp } from "@bayes-platform/mcp-app-host"
import { useLingui } from "@lingui/react/macro"
import { useRef } from "react"
import type { ChatMcpApp } from "../chat-messages"
import { type McpAppStatusHandler, useMcpApp } from "../hooks/use-mcp-app"
import { McpAppPlaceholder } from "./McpAppPlaceholder"

export type McpAppCardProps = {
  app: ChatMcpApp
  html: string
  /** The domains the app declares. Without any, it runs with no network and no frame. */
  csp?: McpAppCsp
  /** The MCP server the app comes from, which names the origin of its sandbox. */
  mcpServerId: string
  onMessage: (text: string) => void
  /**
   * Called each time the card changes state, so the reply shows the tool's text while the card
   * has no app to show: for now (`retrying`) or for good (`failed`, with what went wrong).
   */
  onStatusChange: (toolCallId: string, ...change: Parameters<McpAppStatusHandler>) => void
}

/**
 * The interactive card of an MCP App, sandboxed away from the app. A placeholder covers it until
 * the app is ready; the frame keeps its width meanwhile, so the app measures a real one.
 *
 * A card that starts after the sandbox page failed to load for another one takes no room and
 * shows no placeholder: it loads out of sight, and shows if its app gets ready after all.
 */
export function McpAppCard({
  app,
  html,
  csp,
  mcpServerId,
  onMessage,
  onStatusChange,
}: McpAppCardProps) {
  const { t } = useLingui()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const status = useMcpApp(frameRef, {
    app,
    html,
    csp,
    mcpServerId,
    onMessage,
    onStatusChange: (next, error) => onStatusChange(app.toolCallId, next, error),
  })
  if (status === "failed") return null

  return (
    <div
      aria-hidden={status === "retrying" ? true : undefined}
      className={
        status === "retrying"
          ? "h-0 w-full overflow-hidden"
          : "relative w-full overflow-hidden rounded-xl border"
      }
    >
      <iframe
        ref={frameRef}
        title={t`Interactive card`}
        sandbox={MCP_APP_FRAME_SANDBOX}
        tabIndex={status === "retrying" ? -1 : undefined}
        className={status === "ready" ? "block h-18 w-full" : "invisible block h-18 w-full"}
      />
      {status === "loading" ? <McpAppPlaceholder /> : null}
    </div>
  )
}
