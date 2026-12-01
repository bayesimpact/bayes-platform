import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@bayes-platform/app-ui/components/sidebar"
import { Trans } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { ChartColumnIcon, MessageSquareWarningIcon, ShieldCheckIcon, UsersIcon } from "lucide-react"
import { useMe } from "@/features/account"
import {
  agentMemberAccessOf,
  agentPathParams,
  canUpdateAgent,
  hasAgentAnalytics,
  type StudioAgent,
} from "@/features/agents"
import { AgentProductionStatus } from "@/routes/-components/AgentProductionStatus"

export type AgentPagesNavProps = {
  agent: StudioAgent
}

/**
 * The group about an agent at the bottom of the sidebar, above the person's menu, where it
 * stays while the history scrolls: the version in production,
 * which everyone sees, then the links to the pages about the agent, what the Studio of apps/web
 * reaches by the cards of the agent's page. Each link shows to who may open its page.
 */
export function AgentPagesNav({ agent }: AgentPagesNavProps) {
  const params = agentPathParams(agent)
  const canManage = canUpdateAgent(agent)
  const hasFeedback = canManage && agent.type === "conversation"
  // The safety review opens to the people granted it on this agent, whatever their role.
  const hasSafetyReview = useMe().user.conversationReviewAgentIds.includes(agent.id)
  const hasMembers = agentMemberAccessOf(agent).canRead
  const hasAnalytics = hasAgentAnalytics(agent)
  return (
    // The foot of the sidebar has the padding a group brings in its body.
    <SidebarGroup className="p-0">
      <SidebarGroupLabel>
        <Trans comment="The group of links to the pages about an agent, in the sidebar">
          Agent
        </Trans>
      </SidebarGroupLabel>
      <div className="px-2 pt-1 pb-2">
        <AgentProductionStatus agent={agent} />
      </div>
      <SidebarMenu>
        {hasAnalytics ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              render={
                <Link to="/o/$organizationId/p/$projectId/a/$agentId/analytics" params={params} />
              }
            >
              <ChartColumnIcon aria-hidden />
              <Trans comment="The page of the analytics of an agent's conversations">
                Analytics
              </Trans>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}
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
        {hasMembers ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              render={
                <Link to="/o/$organizationId/p/$projectId/a/$agentId/members" params={params} />
              }
            >
              <UsersIcon aria-hidden />
              <Trans comment="The page of the people who can use an agent">Members</Trans>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}
        {hasSafetyReview ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              render={
                <Link to="/o/$organizationId/p/$projectId/a/$agentId/safety" params={params} />
              }
            >
              <ShieldCheckIcon aria-hidden />
              <Trans comment="The page of the safety review of an agent's sessions">Safety</Trans>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}
      </SidebarMenu>
    </SidebarGroup>
  )
}
