import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import { AgentSettingsButton } from "@/features/agent-settings"
import { AgentMoreActions, type StudioAgent } from "@/features/agents"
import { useIsPhone } from "@/hooks/use-is-phone"

export type AgentHeaderActionsProps = {
  agent: StudioAgent
}

/**
 * The actions on the agent at the end of the top bar of its playground pages: the button of its
 * settings and its « ⋯ » menu, joined in one group. At phone width the shell lists the page's
 * actions in a menu, one per line, so they are not joined there.
 */
export function AgentHeaderActions({ agent }: AgentHeaderActionsProps) {
  const isPhone = useIsPhone()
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
