import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuSub,
  SidebarSeparator,
} from "@bayes-platform/ui/shad/sidebar"
import { useTranslation } from "react-i18next"
import { useParams } from "react-router-dom"
import type { BaseAgentSessionCreatorProps } from "@/common/features/agents/agent-sessions/shared/base-agent-session/components/BaseAgentSessionCreator"
import type { Agent } from "@/common/features/agents/agents.models"
import { selectAgentsData, selectCurrentAgentId } from "@/common/features/agents/agents.selectors"
import { getAgentIcon } from "@/common/features/agents/components/AgentIcon"
import type { Project } from "@/common/features/projects/projects.models"
import { useRoutesBuilder } from "@/common/routes/build-routes/context"
import { ADS } from "@/common/store/async-data-status"
import { useAppSelector } from "@/common/store/hooks"
import { AppNavItem } from "../nav/NavItem"
import { type AgentLinkProps, SidebarAgentSessionList } from "./SidebarAgentSessionList"

export function SidebarAgentList({
  organizationId,
  project,
  action,
  sessionCreator,
  agentLink,
}: {
  project: Project | null
  organizationId: string
  action?: React.ReactNode
  /**
   * A link shown first under the open agent, above its session creator. A prop because only
   * Studio has one: the link to the agent in the playground.
   */
  agentLink?: React.ComponentType<AgentLinkProps>
  /**
   * The component that creates a session from the sidebar. A prop because the playground
   * asks for the prompt variables before creating the session, and only Studio loads the
   * settings it reads. Defaults to the base creator.
   */
  sessionCreator?: React.ComponentType<BaseAgentSessionCreatorProps>
}) {
  const agents = useAppSelector(selectAgentsData)

  if (!ADS.isFulfilled(agents) || !project) return null

  return (
    <WithData
      action={action}
      organizationId={organizationId}
      project={project}
      agents={agents.value}
      sessionCreator={sessionCreator}
      agentLink={agentLink}
    />
  )
}

function WithData({
  organizationId,
  project,
  agents,
  action,
  sessionCreator,
  agentLink: AgentLink,
}: {
  organizationId: string
  project: Project
  agents: Agent[]
  action?: React.ReactNode
  sessionCreator?: React.ComponentType<BaseAgentSessionCreatorProps>
  agentLink?: React.ComponentType<AgentLinkProps>
}) {
  const { t } = useTranslation()
  const { agentId: urlagentId } = useParams()
  const currentAgentId = useAppSelector(selectCurrentAgentId)

  const { build } = useRoutesBuilder()
  return (
    <SidebarGroup>
      <div className="flex items-center gap-2">
        <SidebarGroupLabel className="uppercase flex-1">
          {t(agents.length === 1 ? "agent:agent" : "agent:agents")}
        </SidebarGroupLabel>
        {action}
      </div>

      <SidebarGroupContent>
        {agents.map((agent) => (
          <SidebarMenu key={agent.id}>
            <AppNavItem
              item={{
                id: agent.id,
                title: agent.name,
                url: build.agentRoute({ organizationId, projectId: project.id, agentId: agent.id }),
                isActive: urlagentId === agent.id,
                icon: getAgentIcon(agent.type),
              }}
            >
              {agent.type === "extraction" ? (
                // An extraction agent lists no session here: its link alone, when it is open.
                currentAgentId === agent.id &&
                AgentLink && (
                  <SidebarMenuSub>
                    <AgentLink
                      organizationId={organizationId}
                      projectId={project.id}
                      agentId={agent.id}
                    />
                  </SidebarMenuSub>
                )
              ) : (
                <SidebarAgentSessionList
                  organizationId={organizationId}
                  projectId={project.id}
                  agentId={agent.id}
                  agentType={agent.type}
                  sessionCreator={sessionCreator}
                  agentLink={AgentLink}
                />
              )}
            </AppNavItem>

            <div className="mr-4 mb-2 mt-1">
              <SidebarSeparator />
            </div>
          </SidebarMenu>
        ))}
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
