import { Badge } from "@bayes-platform/app-ui/components/badge"
import type { McpServerOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { LoaderCircleIcon } from "lucide-react"
import type { McpServerConnection } from "../mcp-connection"

export type McpServerConnectionBadgeProps = {
  connection: McpServerConnection
  authStatus: McpServerOutputDto["authStatus"]
}

const WARNING_CLASSES = "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
const SUCCESS_CLASSES = "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"

/**
 * The state of an MCP server in one badge. What the server's own sign-in says comes first:
 * without an authorization there is nothing to connect with. A server nobody asked about yet
 * shows no badge.
 */
export function McpServerConnectionBadge({
  connection,
  authStatus,
}: McpServerConnectionBadgeProps) {
  if (authStatus === "oauthExpired") {
    return (
      <Badge className={WARNING_CLASSES}>
        <Trans>Authorization expired</Trans>
      </Badge>
    )
  }
  if (authStatus === "oauthPending") {
    return (
      <Badge className={WARNING_CLASSES}>
        <Trans>Authorization required</Trans>
      </Badge>
    )
  }
  if (connection.state === "unknown") return null
  const spinner = (
    <LoaderCircleIcon aria-hidden className="animate-spin motion-reduce:animate-none" />
  )
  if (connection.state === "checking") {
    return (
      <Badge variant="secondary">
        {spinner}
        <Trans>Checking…</Trans>
      </Badge>
    )
  }
  if (connection.state === "unavailable") {
    return (
      <Badge variant="secondary">
        <Trans comment="An MCP server whose connection could not be checked">Not checked</Trans>
      </Badge>
    )
  }
  const refreshing = connection.isRefreshing ? spinner : null
  if (connection.inspection.status === "connected") {
    return (
      <Badge className={SUCCESS_CLASSES}>
        {refreshing}
        <Trans comment="An MCP server that answers">Connected</Trans>
      </Badge>
    )
  }
  if (connection.inspection.status === "authorizationRequired") {
    return (
      <Badge className={WARNING_CLASSES}>
        {refreshing}
        <Trans>Authorization required</Trans>
      </Badge>
    )
  }
  return (
    <Badge variant="destructive">
      {refreshing}
      <Trans>Connection failed</Trans>
    </Badge>
  )
}
