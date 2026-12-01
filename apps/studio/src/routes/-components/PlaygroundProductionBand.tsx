import { ProductionBand } from "@/components/shared/ProductionBand"
import { useVersionHistory } from "@/features/agent-versions"
import { canUpdateAgent, type StudioAgent } from "@/features/agents"

export type PlaygroundProductionBandProps = {
  agent: StudioAgent
}

/**
 * The band about the version in production, above every page of an agent's playground, as the
 * Studio of apps/web shows it on an agent's page. It reads the version from the agent itself,
 * so everyone sees it at once. For the agent's managers, it opens the history of the versions,
 * which the agent's frame holds.
 */
export function PlaygroundProductionBand({ agent }: PlaygroundProductionBandProps) {
  const versionHistory = useVersionHistory()
  return (
    <ProductionBand
      production={
        agent.productionRevision === null
          ? null
          : {
              revision: agent.productionRevision,
              name: agent.productionName,
              description: agent.productionDescription,
            }
      }
      onShowVersions={canUpdateAgent(agent) ? versionHistory.show : undefined}
    />
  )
}
