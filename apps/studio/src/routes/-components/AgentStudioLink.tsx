import { SidebarMenuButton, SidebarMenuItem } from "@bayes-platform/app-ui/components/sidebar"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import { Trans, useLingui } from "@lingui/react/macro"
import { LayoutGridIcon } from "lucide-react"
import { agentPathParams, type StudioAgent } from "@/features/agents"

export type AgentStudioLinkProps = {
  agent: StudioAgent
}

/**
 * The link to the agent's page in the Studio of apps/web, in the sidebar under the version in
 * production. It opens in a new tab, with a full page load, as the other apps do from the « ⋯ »
 * menu: the Studio is an app of its own.
 */
export function AgentStudioLink({ agent }: AgentStudioLinkProps) {
  const { t } = useLingui()
  const { organizationId, projectId, agentId } = agentPathParams(agent)
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        render={
          <ExternalLink
            href={`/studio/o/${organizationId}/p/${projectId}/a/${agentId}`}
            title={t`The agent's page in the Studio.`}
          />
        }
      >
        <LayoutGridIcon aria-hidden />
        <Trans comment="The link to the agent's page in the Studio of the platform, where the playground comes from">
          Open in the Studio
        </Trans>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}
