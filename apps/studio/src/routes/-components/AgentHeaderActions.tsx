import { SidePanelButtons } from "@/components/shared/SidePanelButtons"
import { AgentSettingsButton } from "@/features/agent-settings"
import { AgentMoreActions, type StudioAgent } from "@/features/agents"

export type AgentHeaderActionsProps = {
  agent: StudioAgent
}

/**
 * The actions on the agent at the end of the top bar of a new conversation: its « ⋯ » menu
 * alone, then the button of its settings, in the group of the buttons that open the side panel.
 * An open conversation places the same ones around its own (`ConversationPage`).
 */
export function AgentHeaderActions({ agent }: AgentHeaderActionsProps) {
  return (
    <>
      <AgentMoreActions agent={agent} />
      <SidePanelButtons>
        <AgentSettingsButton />
      </SidePanelButtons>
    </>
  )
}
