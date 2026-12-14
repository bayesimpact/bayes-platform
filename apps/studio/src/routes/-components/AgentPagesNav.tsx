import { SidebarGroup, SidebarMenu } from "@bayes-platform/app-ui/components/sidebar"
import type { StudioAgent } from "@/features/agents"
import { AgentPageLinks } from "@/routes/-components/AgentPageLinks"
import { AgentProductionStatus } from "@/routes/-components/AgentProductionStatus"
import { AgentStudioLink } from "@/routes/-components/AgentStudioLink"
import { agentPageLinks } from "@/routes/-components/agent-page-links"

export type AgentPagesNavProps = {
  agent: StudioAgent
}

/**
 * The group about an agent at the bottom of the sidebar, above the person's menu, where it
 * stays while the history scrolls: the version in production, which everyone sees and which
 * opens a dialog about it, the link to the agent in the Studio of apps/web, then the links to
 * the pages about the agent (`AgentPageLinks`), hidden for now (`agentPageLinks`).
 */
export function AgentPagesNav({ agent }: AgentPagesNavProps) {
  return (
    // The foot of the sidebar has the padding a group brings in its body.
    <SidebarGroup className="p-0">
      <SidebarMenu>
        <AgentProductionStatus agent={agent} />
        <AgentStudioLink agent={agent} />
        {agentPageLinks.isShown ? <AgentPageLinks agent={agent} /> : null}
      </SidebarMenu>
    </SidebarGroup>
  )
}
