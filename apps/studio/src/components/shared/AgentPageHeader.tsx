import type { AgentParamsDto, AgentTypeDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import type { ReactNode } from "react"
import { AgentTypeIcon } from "./AgentTypeIcon"
import { BackLink } from "./BackLink"
import { PageHeader } from "./PageHeader"

export type AgentPageHeaderProps = {
  /** What the page is: the feedback on the agent, its members. */
  title: ReactNode
  /** The agent the page is about, and the way back to its first page. */
  agent: AgentParamsDto
  agentName: string
  agentType: AgentTypeDto
  /** The page's actions, shown at the end of the top bar. */
  actions?: ReactNode
}

/**
 * The top of a page about an agent, outside its playground, as the Studio of apps/web heads them:
 * the page's title, then the agent's name and type, with the way back to the agent's first page.
 */
export function AgentPageHeader({
  title,
  agent,
  agentName,
  agentType,
  actions,
}: AgentPageHeaderProps) {
  return (
    <PageHeader
      title={title}
      actions={actions}
      back={
        <BackLink to="/o/$organizationId/p/$projectId/a/$agentId" params={agent}>
          {agentName}
        </BackLink>
      }
      description={
        <span className="flex flex-wrap items-center gap-2 [&>svg]:size-4">
          <span>{agentName}</span>
          <span aria-hidden>•</span>
          {agentType === "extraction" ? (
            <Trans comment="The type of an agent that extracts data from documents">
              Extraction
            </Trans>
          ) : (
            <Trans comment="The type of an agent that holds conversations">Conversation</Trans>
          )}
          <AgentTypeIcon type={agentType} />
        </span>
      }
    />
  )
}
