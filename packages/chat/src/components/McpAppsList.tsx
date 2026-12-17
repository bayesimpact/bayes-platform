import type { ChatMcpApp } from "../chat-messages"
import { type AppsHtml, findMcpAppHtml, type UnavailableApps } from "../mcp-apps"
import { McpAppCard, type McpAppCardProps } from "./McpAppCard"
import { McpAppNotice } from "./McpAppNotice"
import { McpAppPlaceholder } from "./McpAppPlaceholder"

export type McpAppsListProps = {
  apps: ChatMcpApp[]
  appsHtml: AppsHtml
  /** The apps whose card has no app to show, for now or for good. */
  unavailableApps: UnavailableApps
  onAppMessage: (text: string) => void
  onAppStatusChange: McpAppCardProps["onStatusChange"]
}

/**
 * The MCP App cards of a reply, in the order of its tool calls: a placeholder while their HTML
 * loads, nothing for an app with no HTML, and a notice for one that could not render. An app
 * that starts with little hope shows the notice too, and its card if it comes.
 */
export function McpAppsList({
  apps,
  appsHtml,
  unavailableApps,
  onAppMessage,
  onAppStatusChange,
}: McpAppsListProps) {
  return (
    <div className="flex flex-col gap-3 empty:hidden">
      {apps.map((app) => {
        const unavailable = unavailableApps.get(app.toolCallId)
        if (unavailable?.status === "failed") {
          return <McpAppNotice key={app.toolCallId} sandboxOrigin={unavailable.sandboxOrigin} />
        }
        const source = findMcpAppHtml(app, appsHtml.htmls)
        if (source !== null) {
          return (
            <div key={app.toolCallId} className="flex flex-col">
              {unavailable?.status === "retrying" ? <McpAppNotice /> : null}
              <McpAppCard
                app={app}
                html={source.html}
                csp={source.csp}
                mcpServerId={source.mcpServerId}
                onMessage={onAppMessage}
                onStatusChange={onAppStatusChange}
              />
            </div>
          )
        }
        return appsHtml.isPending ? (
          <div key={app.toolCallId} className="relative min-h-18">
            <McpAppPlaceholder />
          </div>
        ) : null
      })}
    </div>
  )
}
