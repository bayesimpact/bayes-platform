import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bayes-platform/app-ui/components/empty"
import type { AgentParamsDto, McpServerOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { ExternalLinkIcon, ServerIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useToggleMcpServer } from "../api/mutations"
import { LiveSettingNotice } from "./LiveSettingNotice"
import { McpServerRow } from "./McpServerRow"
import { McpServerToolsDialog } from "./McpServerToolsDialog"

export type McpServersSettingsProps = {
  agent: AgentParamsDto
  /** The servers of the project this agent may turn on. */
  servers: McpServerOutputDto[]
  /** The MCP servers that are on for the agent. */
  enabledServerIds: string[]
  isDisabled: boolean
}

/**
 * The MCP servers the agent can call tools of: each server of the project it may use, on or off
 * for this agent, with a look at the tools the server provides. A switch applies at once.
 */
export function McpServersSettings({
  agent,
  servers,
  enabledServerIds,
  isDisabled,
}: McpServersSettingsProps) {
  const { t } = useLingui()
  const toggle = useToggleMcpServer(agent)
  const [inspectedServerId, setInspectedServerId] = useState<string | null>(null)
  const inspectedServer = servers.find((server) => server.id === inspectedServerId)

  if (servers.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ServerIcon aria-hidden />
          </EmptyMedia>
          <EmptyTitle>
            <Trans>No MCP servers</Trans>
          </EmptyTitle>
          <EmptyDescription>
            <Trans>
              Add MCP servers to this workspace to give your agents access to external tools.
            </Trans>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <a
        className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
        href={`/studio/o/${agent.organizationId}/p/${agent.projectId}/mcp-servers`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Trans>MCP Servers</Trans>
        <ExternalLinkIcon aria-hidden className="size-3.5" />
      </a>
      <LiveSettingNotice />
      <ul className="flex flex-col gap-3">
        {servers.map((server) => (
          <McpServerRow
            key={server.id}
            project={agent}
            server={server}
            isEnabled={enabledServerIds.includes(server.id)}
            isDisabled={isDisabled || toggle.isPending}
            onViewTools={() => setInspectedServerId(server.id)}
            onToggle={(isEnabled) =>
              toggle.mutate(
                { mcpServerId: server.id, isEnabled },
                {
                  onSuccess: () =>
                    toast.success(isEnabled ? t`MCP server enabled` : t`MCP server disabled`),
                  onError: () =>
                    toast.error(
                      isEnabled ? t`Failed to enable MCP server` : t`Failed to disable MCP server`,
                    ),
                },
              )
            }
          />
        ))}
      </ul>
      {inspectedServer ? (
        <McpServerToolsDialog
          project={agent}
          server={inspectedServer}
          onClose={() => setInspectedServerId(null)}
        />
      ) : null}
    </div>
  )
}
