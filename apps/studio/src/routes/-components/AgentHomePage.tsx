import { Trans } from "@lingui/react/macro"
import { PageContainer } from "@/components/shared/PageContainer"
import { PageHeader } from "@/components/shared/PageHeader"
import { useMe } from "@/features/account"
import type { StudioAgent } from "@/features/agents"

export type AgentHomePageProps = {
  agent: StudioAgent
}

/**
 * The first page of an extraction agent, which greets the person and names the agent's project:
 * its playground is not built here yet. A conversation agent opens on its playground instead.
 */
export function AgentHomePage({ agent }: AgentHomePageProps) {
  const { user } = useMe()
  const personName = user.name
  const projectName = agent.project.name
  return (
    <PageContainer>
      <PageHeader
        title={agent.name}
        description={
          <Trans>
            Hello {personName}. This is the Studio of {projectName}, where its agents are set up.
          </Trans>
        }
      />
    </PageContainer>
  )
}
