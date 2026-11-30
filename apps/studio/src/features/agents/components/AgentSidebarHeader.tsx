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
 * that switches agent; with one, it simply shows.
 */
export function AgentSidebarHeader({ currentAgent }: AgentSidebarHeaderProps) {
  const { groups } = useStudioWorkspace()
  const openCommandCenter = useOpenAgentCommandCenter()
  if (openCommandCenter) {
    return (
      <AgentSwitcher
        currentAgent={currentAgent}
        showProject={groups.length > 1}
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
