import { createContext, useContext } from "react"

/** Whether the panel of the agent's settings shows, and how to open and close it. */
export type AgentSettingsPanelState = {
  isOpen: boolean
  toggle: () => void
  close: () => void
}

export const AgentSettingsPanelContext = createContext<AgentSettingsPanelState | null>(null)

/** The state of the settings panel, which the agent's frame holds for all its pages. */
export function useAgentSettingsPanel(): AgentSettingsPanelState {
  const state = useContext(AgentSettingsPanelContext)
  if (!state) throw new Error("useAgentSettingsPanel needs an AgentSettingsPanelProvider above it")
  return state
}
