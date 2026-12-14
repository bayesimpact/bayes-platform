import { createContext, use } from "react"

/** Opens the command center, or `null` for a person with a single place to go, who has none. */
export const AgentCommandCenterContext = createContext<(() => void) | null>(null)

/**
 * The way to open the command center that switches agent, for the buttons that show it. `null`
 * when the person has one agent, or one project with no agent, and nothing else: there is
 * nothing to switch to, and no button shows.
 */
export function useOpenAgentCommandCenter(): (() => void) | null {
  return use(AgentCommandCenterContext)
}
