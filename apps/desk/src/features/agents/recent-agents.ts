const RECENT_AGENTS_KEY = "desk.recentAgentIds"

/** Where the Desk kept the one agent it remembered, before it remembered several. */
const FORMER_LAST_AGENT_KEY = "desk.lastAgentId"

/** How many agents the Desk remembers the person opened. */
export const RECENT_AGENTS_MAX = 5

/** The agents the person opened once one more is, the newest first, each once. */
export function withRecentAgent(agentIds: string[], agentId: string): string[] {
  return [agentId, ...agentIds.filter((id) => id !== agentId)].slice(0, RECENT_AGENTS_MAX)
}

/**
 * The agents the person last opened on this device, the newest first: none when storage is
 * unavailable, or holds something else than a list of ids. A device that has no list yet gives
 * the one agent the Desk remembered before, so the Desk still opens on it.
 */
export function readRecentAgentIds(): string[] {
  try {
    const stored = window.localStorage.getItem(RECENT_AGENTS_KEY)
    if (stored === null) {
      const formerLastAgentId = window.localStorage.getItem(FORMER_LAST_AGENT_KEY)
      return formerLastAgentId ? [formerLastAgentId] : []
    }
    const agentIds: unknown = JSON.parse(stored)
    if (!Array.isArray(agentIds)) return []
    return agentIds.filter((id) => typeof id === "string").slice(0, RECENT_AGENTS_MAX)
  } catch {
    // Storage can be blocked (private mode, site data off): the Desk then opens the first agent.
    return []
  }
}

/** The agent the person last opened on this device, or `null` when none is remembered. */
export function readLastAgentId(): string | null {
  return readRecentAgentIds()[0] ?? null
}

/** Remembers the agent the person opened: the Desk opens on it next time, and lists it as recent. */
export function rememberLastAgent(agentId: string): void {
  try {
    window.localStorage.setItem(
      RECENT_AGENTS_KEY,
      JSON.stringify(withRecentAgent(readRecentAgentIds(), agentId)),
    )
  } catch {
    // Storage can be blocked: the Desk then remembers nothing, which is fine.
  }
}

/** Forgets every agent the person opened, so the Desk opens on its first agent next time. */
export function forgetRecentAgents(): void {
  try {
    window.localStorage.removeItem(RECENT_AGENTS_KEY)
    window.localStorage.removeItem(FORMER_LAST_AGENT_KEY)
  } catch {
    // Storage can be blocked: there is nothing to forget then.
  }
}
