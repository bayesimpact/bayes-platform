import { useOpenAgentCommandCenter } from "../agent-command-center-context"
import { useStudioWorkspace } from "../hooks/use-studio-workspace"
import type { StudioAgent } from "../studio-agents"
import { AgentIdentity } from "./AgentIdentity"
import { AgentSwitcher } from "./AgentSwitcher"

export type AgentSidebarHeaderProps = {
  currentAgent: StudioAgent
}

/**
 * The top of the sidebar: the current agent. With several agents, it opens the command center
 * that switches agent; with one, it simply shows. With several projects, it names the agent's.
 */
export function AgentSidebarHeader({ currentAgent }: AgentSidebarHeaderProps) {
  const { projects } = useStudioWorkspace()
  const openCommandCenter = useOpenAgentCommandCenter()
  if (openCommandCenter) {
    return (
      <AgentSwitcher
        currentAgent={currentAgent}
        // A project with no agent counts: the person has another place an agent could be in.
        showProject={projects.length > 1}
        onOpen={openCommandCenter}
      />
    )
  }
  return (
    <div className="flex h-8 items-center gap-2 p-2 text-sm">
      <AgentIdentity agent={currentAgent} showProject={false} />
    </div>
  )
}
