import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@bayes-platform/app-ui/components/sidebar"
import { Trans } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { SquarePenIcon } from "lucide-react"
import { agentParamsOf } from "@/lib/agent-params"
import type { HistoryAgent } from "../history-entries"

export type NewSessionLinkProps = {
  agent: HistoryAgent
}

/**
 * Opens a new playground conversation with the current agent, on the agent's first page. An
 * extraction agent has no such link yet: its playground is not built in this app.
 */
export function NewSessionLink({ agent }: NewSessionLinkProps) {
  if (agent.type !== "conversation") return null
  return (
    <div className="p-2">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            render={
              <Link
                to="/o/$organizationId/p/$projectId/a/$agentId"
                params={agentParamsOf(agent)}
                activeOptions={{ exact: true }}
              />
            }
          >
            <SquarePenIcon aria-hidden />
            <Trans>New conversation</Trans>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </div>
  )
}
