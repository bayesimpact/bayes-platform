import { SidebarMenuButton, SidebarMenuItem } from "@bayes-platform/app-ui/components/sidebar"
import { Trans, useLingui } from "@lingui/react/macro"
import { LayoutGridIcon } from "lucide-react"
import type { StudioAgent } from "@/features/agents"
import { useStudioAgentLink } from "@/routes/-components/use-studio-agent-link"

export type AgentStudioLinkProps = {
  agent: StudioAgent
}

/**
 * The link to the agent's page in the Studio of apps/web, in the sidebar under the version in
 * production. It opens in the same tab, with a full page load: the Studio is an app of its own.
 */
export function AgentStudioLink({ agent }: AgentStudioLinkProps) {
  const { t } = useLingui()
  const studioLink = useStudioAgentLink(agent)
  return (
    <SidebarMenuItem>
      <SidebarMenuButton render={<a {...studioLink} title={t`The agent's page in the Studio.`} />}>
        <LayoutGridIcon aria-hidden />
        <Trans comment="The link to the agent's page in the Studio of the platform, where the playground comes from">
          Open in the Studio
        </Trans>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}
