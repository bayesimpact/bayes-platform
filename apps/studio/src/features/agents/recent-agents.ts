const RECENT_AGENTS_KEY = "studio.recentAgentIds"

/** How many agents the app remembers the person opened. */
export const RECENT_AGENTS_MAX = 5

/** The agents the person opened once one more is, the newest first, each once. */
export function withRecentAgent(agentIds: string[], agentId: string): string[] {
  return [agentId, ...agentIds.filter((id) => id !== agentId)].slice(0, RECENT_AGENTS_MAX)
}

/**
 * The agents the person last opened on this device, the newest first: none when storage is
 * unavailable, or holds something else than a list of ids.
 */
export function readRecentAgentIds(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(RECENT_AGENTS_KEY) ?? "[]")
    if (!Array.isArray(stored)) return []
    return stored.filter((id) => typeof id === "string").slice(0, RECENT_AGENTS_MAX)
  } catch {
    // Storage can be blocked (private mode, site data off): the app then opens the first agent.
    return []
  }
}

function writeRecentAgentIds(agentIds: string[]): void {
  try {
    window.localStorage.setItem(RECENT_AGENTS_KEY, JSON.stringify(agentIds))
  } catch {
    // Storage can be blocked: the app then remembers nothing, which is fine.
  }
}

/** The agent the person last opened on this device, or `null` when none is remembered. */
export function readLastAgentId(): string | null {
  return readRecentAgentIds()[0] ?? null
}

/** Remembers the agent the person opened: the app opens on it next time, and lists it as recent. */
export function rememberLastAgent(agentId: string): void {
  writeRecentAgentIds(withRecentAgent(readRecentAgentIds(), agentId))
}

/** Forgets an agent, such as one just deleted, so the app neither opens on it nor lists it. */
export function forgetAgent(agentId: string): void {
  writeRecentAgentIds(readRecentAgentIds().filter((id) => id !== agentId))
}

/** Forgets every agent the person opened, so the app opens on its first agent next time. */
export function forgetRecentAgents(): void {
  try {
    window.localStorage.removeItem(RECENT_AGENTS_KEY)
  } catch {
    // Storage can be blocked: there is nothing to forget then.
  }
}
