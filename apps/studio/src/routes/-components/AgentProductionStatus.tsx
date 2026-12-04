import { ProductionStatus } from "@/components/shared/ProductionStatus"
import { useVersionHistory } from "@/features/agent-versions"
import { agentPathParams, canUpdateAgent, type StudioAgent } from "@/features/agents"

export type AgentProductionStatusProps = {
  agent: StudioAgent
}

/**
 * The version in production of an agent, in the sidebar of its pages, as the Studio of apps/web
 * shows it on an agent's page: a line of the sidebar that opens a dialog about it. It reads the
 * version from the agent itself, so everyone sees it at once. For the agent's managers, the
 * dialog opens the history of the versions, which the agent's frame holds.
 */
export function AgentProductionStatus({ agent }: AgentProductionStatusProps) {
  const versionHistory = useVersionHistory()
  const { organizationId, projectId, agentId } = agentPathParams(agent)
  return (
    <ProductionStatus
      production={
        agent.productionRevision === null
          ? null
          : {
              revision: agent.productionRevision,
              name: agent.productionName,
              description: agent.productionDescription,
            }
      }
      appUrl={`/app/o/${organizationId}/p/${projectId}/a/${agentId}`}
      onShowVersions={canUpdateAgent(agent) ? versionHistory.show : undefined}
    />
  )
}
