import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import type { AgentParamsDto, AgentTypeDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { useId } from "react"
import { toast } from "sonner"
import { useToggleMcpServer } from "../api/mutations"
import { mcpServersQueryOptions } from "../api/queries"
import { LiveSettingNotice } from "./LiveSettingNotice"
import { TabLoadState } from "./TabLoadState"

export type McpServersSettingsProps = {
  agent: AgentParamsDto
  agentType: AgentTypeDto
  /** The MCP servers that are on for the agent. */
  enabledServerIds: string[]
  isDisabled: boolean
}

/**
 * The MCP servers the agent can call tools of: each server of the project, on or off for this
 * agent. A tick applies at once. An extraction agent gets the servers the platform provides.
 */
export function McpServersSettings({
  agent,
  agentType,
  enabledServerIds,
  isDisabled,
}: McpServersSettingsProps) {
  const { t } = useLingui()
  const id = useId()
  const toggle = useToggleMcpServer(agent)
  // useQuery: the tab waits for its list with its own skeleton, beside a page that goes on.
  const servers = useQuery(mcpServersQueryOptions(agent))
  if (!servers.data) {
    return (
      <TabLoadState
        isPending={servers.isPending}
        failure={<Trans>The MCP servers of this project could not load.</Trans>}
      />
    )
  }
  const offered = servers.data.filter((server) => agentType === "conversation" || server.isBuiltIn)
  if (offered.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        <Trans>Add MCP servers to this project to give your agents access to external tools.</Trans>
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <LiveSettingNotice />
      <ul className="flex flex-col gap-3">
        {offered.map((server) => {
          const name = server.name
          return (
            <li key={server.id}>
              <Field orientation="horizontal">
                <Checkbox
                  id={`${id}-${server.id}`}
                  checked={enabledServerIds.includes(server.id)}
                  disabled={isDisabled || toggle.isPending}
                  onCheckedChange={(isChecked) =>
                    toggle.mutate(
                      { mcpServerId: server.id, isEnabled: isChecked === true },
                      { onError: () => toast.error(t`${name} could not be changed. Try again.`) },
                    )
                  }
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <FieldLabel htmlFor={`${id}-${server.id}`} className="font-normal">
                    {name}
                    {server.isBuiltIn ? (
                      <Badge variant="secondary">
                        <Trans comment="An MCP server the platform provides to every project">
                          Built-in
                        </Trans>
                      </Badge>
                    ) : null}
                  </FieldLabel>
                  <FieldDescription className="truncate">{server.url}</FieldDescription>
                </div>
              </Field>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
