import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import { Switch } from "@bayes-platform/app-ui/components/switch"
import type { McpServerOutputDto, ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { ServerIcon, WrenchIcon } from "lucide-react"
import { mcpServerInspectionQueryOptions } from "../api/queries"
import { connectionOf } from "../mcp-connection"
import { McpServerConnectionBadge } from "./McpServerConnectionBadge"

export type McpServerRowProps = {
  project: ProjectParamsDto
  server: McpServerOutputDto
  /** Whether the server is on for the agent. */
  isEnabled: boolean
  isDisabled: boolean
  onToggle: (isEnabled: boolean) => void
  onViewTools: () => void
}

/**
 * An MCP server of the project in the agent's settings: its name, what is known of its
 * connection, a look at its tools, and its switch for this agent.
 */
export function McpServerRow({
  project,
  server,
  isEnabled,
  isDisabled,
  onToggle,
  onViewTools,
}: McpServerRowProps) {
  // useQuery: what the last look at the server's tools said. It never connects by itself:
  // opening an agent must not connect to every server of the project.
  const inspection = useQuery({
    ...mcpServerInspectionQueryOptions(project, server.id),
    enabled: false,
  })
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
        <ServerIcon aria-hidden className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {server.name}
          {server.isBuiltIn ? (
            <Badge variant="secondary">
              <Trans comment="An MCP server the platform provides to every project">Built-in</Trans>
            </Badge>
          ) : null}
          <McpServerConnectionBadge
            connection={connectionOf(inspection)}
            authStatus={server.authStatus}
          />
        </p>
        {server.isBuiltIn ? (
          <p className="text-sm text-muted-foreground">
            <Trans>Built into the platform, no configuration needed.</Trans>
          </p>
        ) : null}
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={onViewTools}>
        <WrenchIcon aria-hidden />
        <Trans>View tools</Trans>
      </Button>
      <Switch
        aria-label={server.name}
        checked={isEnabled}
        disabled={isDisabled}
        onCheckedChange={onToggle}
      />
    </li>
  )
}
