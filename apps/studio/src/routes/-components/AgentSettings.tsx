import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { AgentSettingsPanel, type SettingsAction } from "@/features/agent-settings"
import { useVersionHistory } from "@/features/agent-versions"
import {
  canUpdateAgent,
  flattenStudioAgents,
  type StudioAgent,
  useStudioWorkspace,
} from "@/features/agents"

export type AgentSettingsProps = {
  pageActions?: SettingsAction[]
  agent: StudioAgent
  agentParams: AgentParamsDto
}

/**
 * The settings panel of an agent, with what the agent's project gives it: whether the person
 * may change the agent, the project's feature flags, and the project's other conversation
 * agents, which the agent can call.
 */
export function AgentSettings({ agent, agentParams, pageActions }: AgentSettingsProps) {
  const { groups } = useStudioWorkspace()
  const versionHistory = useVersionHistory()
  const otherAgents = flattenStudioAgents(groups)
    .filter(
      (candidate) =>
        candidate.project.id === agent.project.id &&
        candidate.id !== agent.id &&
        candidate.type === "conversation",
    )
    .map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      isPublished: candidate.isPublished,
    }))
  return (
    <AgentSettingsPanel
      pageActions={pageActions}
      agent={agentParams}
      agentType={agent.type}
      canEdit={canUpdateAgent(agent)}
      featureFlags={agent.project.featureFlags}
      projectPermissions={agent.project.permissions}
      otherAgents={otherAgents}
      onShowVersions={versionHistory.show}
    />
  )
}
