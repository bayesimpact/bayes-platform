import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@bayes-platform/app-ui/components/sidebar"
import { Trans } from "@lingui/react/macro"
import { Link, useNavigate, useSearch } from "@tanstack/react-router"
import {
  ChartColumnIcon,
  CodeXmlIcon,
  MessageSquareWarningIcon,
  ShieldCheckIcon,
  TagsIcon,
  UsersIcon,
} from "lucide-react"
import { AgentName } from "@/components/shared/AgentName"
import { useMe } from "@/features/account"
import { useHasSessionCategories } from "@/features/agent-settings"
import {
  agentMemberAccessOf,
  agentPathParams,
  canUpdateAgent,
  hasAgentAnalytics,
  hasAgentEmbed,
  type StudioAgent,
} from "@/features/agents"
import { AgentProductionStatus } from "@/routes/-components/AgentProductionStatus"

export type AgentPagesNavProps = {
  agent: StudioAgent
}

/**
 * The group about an agent at the bottom of the sidebar, above the person's menu, where it
 * stays while the history scrolls: the agent's name, the version in production,
 * which everyone sees, then the links to the pages about the agent, what the Studio of apps/web
 * reaches by the cards of the agent's page. Each link shows to who may open its page. Embed
 * and the categories open a sheet over the page rather than a page.
 */
export function AgentPagesNav({ agent }: AgentPagesNavProps) {
  const params = agentPathParams(agent)
  const canManage = canUpdateAgent(agent)
  const hasFeedback = canManage && agent.type === "conversation"
  // The safety review opens to the people granted it on this agent, whatever their role.
  const hasSafetyReview = useMe().user.conversationReviewAgentIds.includes(agent.id)
  const hasMembers = agentMemberAccessOf(agent).canRead
  const hasAnalytics = hasAgentAnalytics(agent)
  const hasEmbed = hasAgentEmbed(agent)
  const hasCategories = useHasSessionCategories(params, agent.type)
  const navigate = useNavigate()
  const isEmbedOpen = useSearch({ strict: false, select: (search) => search.embed === true })
  const isCategoriesOpen = useSearch({
    strict: false,
    select: (search) => search.categories === true,
  })
  return (
    // The foot of the sidebar has the padding a group brings in its body.
    <SidebarGroup className="p-0">
      {/* The group opens on the agent it is about: its name on one line, then what it is. */}
      <div className="flex min-w-0 flex-col gap-0.5 px-2 pt-2 pb-1">
        <span className="text-sm font-medium">
          <AgentName name={agent.name} type={agent.type} />
        </span>
        <span className="text-xs font-medium text-sidebar-foreground/70">
          <Trans comment="Under the name of an agent, at the top of the group of the sidebar about it">
            Agent
          </Trans>
        </span>
      </div>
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
        {hasEmbed ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={isEmbedOpen}
              onClick={() =>
                void navigate({ to: ".", search: (previous) => ({ ...previous, embed: true }) })
              }
            >
              <CodeXmlIcon aria-hidden />
              <Trans comment="Opens the sheet of how an agent is embedded outside the platform">
                Embed
              </Trans>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}
        {hasCategories ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={isCategoriesOpen}
              onClick={() =>
                void navigate({
                  to: ".",
                  search: (previous) => ({ ...previous, categories: true }),
                })
              }
            >
              <TagsIcon aria-hidden />
              <Trans comment="Opens the sheet of the categories an agent sorts its conversations in">
                Conversation categories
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
