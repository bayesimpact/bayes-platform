import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@bayes-platform/app-ui/components/sidebar"
import { Trans } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { MessageSquareWarningIcon } from "lucide-react"
import { agentPathParams, canUpdateAgent, type StudioAgent } from "@/features/agents"

export type AgentPagesNavProps = {
  agent: StudioAgent
}

/**
 * The links of the sidebar to the pages about an agent, beside its playground: what the Studio
 * of apps/web reaches by the cards of the agent's page. Each shows to who may open its page, and
 * the group shows only when one does.
 */
export function AgentPagesNav({ agent }: AgentPagesNavProps) {
  const params = agentPathParams(agent)
  const canManage = canUpdateAgent(agent)
  const hasFeedback = canManage && agent.type === "conversation"
  if (!hasFeedback) return null
  return (
    <SidebarGroup>
      <SidebarGroupLabel>
        <Trans comment="The group of links to the pages about an agent, in the sidebar">
          Agent
        </Trans>
      </SidebarGroupLabel>
      <SidebarMenu>
        {hasFeedback ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link to="/o/$organizationId/p/$projectId/a/$agentId/f" params={params} />}
            >
              <MessageSquareWarningIcon aria-hidden />
              <Trans comment="The page of the feedback on an agent's replies">Feedback</Trans>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}
      </SidebarMenu>
    </SidebarGroup>
  )
}
