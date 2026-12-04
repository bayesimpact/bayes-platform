import { SidebarMenuButton, SidebarMenuItem } from "@bayes-platform/app-ui/components/sidebar"
import { Trans } from "@lingui/react/macro"
import { Link, useNavigate, useSearch } from "@tanstack/react-router"
import {
  ChartColumnIcon,
  CodeXmlIcon,
  MessageSquareWarningIcon,
  PencilIcon,
  ShieldCheckIcon,
  TagsIcon,
  UsersIcon,
} from "lucide-react"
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

export type AgentPageLinksProps = {
  agent: StudioAgent
}

/**
 * The links to the pages about an agent, in the group at the bottom of the sidebar, under the
 * version in production: what the Studio of apps/web reaches by the cards of the agent's page.
 * Each link shows to who may open its page. Rename agent, Embed and the categories open a sheet
 * over the page rather than a page. `AgentPagesNav` shows them while `agentPageLinks.isShown`.
 */
export function AgentPageLinks({ agent }: AgentPageLinksProps) {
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
  const isRenameOpen = useSearch({ strict: false, select: (search) => search.rename === true })
  const isEmbedOpen = useSearch({ strict: false, select: (search) => search.embed === true })
  const isCategoriesOpen = useSearch({
    strict: false,
    select: (search) => search.categories === true,
  })
  return (
    <>
      {canManage ? (
        <SidebarMenuItem>
          <SidebarMenuButton
            isActive={isRenameOpen}
            onClick={() =>
              void navigate({ to: ".", search: (previous) => ({ ...previous, rename: true }) })
            }
          >
            <PencilIcon aria-hidden />
            <Trans comment="Opens the sheet that renames an agent">Rename agent</Trans>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ) : null}
      {hasAnalytics ? (
        <SidebarMenuItem>
          <SidebarMenuButton
            render={
              <Link to="/o/$organizationId/p/$projectId/a/$agentId/analytics" params={params} />
            }
          >
            <ChartColumnIcon aria-hidden />
            <Trans comment="The page of the analytics of an agent's conversations">Analytics</Trans>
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
            render={<Link to="/o/$organizationId/p/$projectId/a/$agentId/safety" params={params} />}
          >
            <ShieldCheckIcon aria-hidden />
            <Trans comment="The page of the safety review of an agent's sessions">Safety</Trans>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ) : null}
    </>
  )
}
