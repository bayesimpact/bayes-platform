/**
 * What the cards of one chat found out about the sandbox of MCP Apps in this browser, for as
 * long as the page lives. Two things rest on it:
 *
 * - a card that starts after the sandbox page failed to load shows the tool's text at once, and
 *   keeps loading behind it, so a network that blocks the sandbox origin costs one wait, not one
 *   per card. The first card that loads forgets the failure: once the origin is allowed, the
 *   cards come back with no reload;
 * - a failure is reported once: every card of a conversation fails the same way behind such a
 *   network, and one report says it.
 */
export type McpAppSandboxHealth = {
  /** Whether the sandbox page last failed to load: the next cards then expect to fail too. */
  isFailing: () => boolean
  /** A card's sandbox page did not load. */
  markFailed: () => void
  /** A card's sandbox page loaded. */
  markLoaded: () => void
  /** Whether this failure is new, and so to report: `false` once the same key was claimed. */
  claimReport: (key: string) => boolean
}

export function createMcpAppSandboxHealth(): McpAppSandboxHealth {
  let isFailing = false
  const reported = new Set<string>()
  return {
    isFailing: () => isFailing,
    markFailed: () => {
      isFailing = true
    },
    markLoaded: () => {
      isFailing = false
    },
    claimReport: (key) => {
      if (reported.has(key)) return false
      reported.add(key)
      return true
    },
  }
}
