import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import { useIsSidePanelHostOpen } from "@bayes-platform/app-ui/compositions/use-side-panel-host-open"
import { AgentSettingsButton } from "@/features/agent-settings"
import { AgentMoreActions, type StudioAgent } from "@/features/agents"
import { useIsPhone } from "@/hooks/use-is-phone"

export type AgentHeaderActionsProps = {
  agent: StudioAgent
}

/**
 * The actions on the agent at the end of the top bar of its playground pages: the button of its
 * settings and its « ⋯ » menu, joined in one group. While the side panel shows, the settings
 * open from its « + » menu: the « ⋯ » menu stays alone, out of any group. At phone width the
 * shell lists the page's actions in a menu, one per line, so they are not joined there.
 */
export function AgentHeaderActions({ agent }: AgentHeaderActionsProps) {
  const isPhone = useIsPhone()
  const isSidePanelOpen = useIsSidePanelHostOpen()
  if (isSidePanelOpen) return <AgentMoreActions agent={agent} />
  if (isPhone) {
    return (
      <>
        <AgentSettingsButton />
        <AgentMoreActions agent={agent} />
      </>
    )
  }
  return (
    <ButtonGroup>
      <AgentSettingsButton />
      <AgentMoreActions agent={agent} />
    </ButtonGroup>
  )
}
