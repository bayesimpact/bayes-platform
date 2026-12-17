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
 *
 * The health is kept by scope (`sandboxScopeOf` of `@bayes-platform/mcp-app-host`): the apps of
 * one MCP server when each server has its own origin, since a network may block one origin and
 * let another through.
 */
export type McpAppSandboxHealth = {
  /** Whether the sandbox page of this scope last failed to load: its next cards expect to fail too. */
  isFailing: (scope: string) => boolean
  /** A card's sandbox page did not load. */
  markFailed: (scope: string) => void
  /** A card's sandbox page loaded. */
  markLoaded: (scope: string) => void
  /** Whether this failure is new, and so to report: `false` once the same key was claimed. */
  claimReport: (key: string) => boolean
  /** The report of this failure did not leave: the next card that fails the same way sends it. */
  releaseReport: (key: string) => void
}

export function createMcpAppSandboxHealth(): McpAppSandboxHealth {
  const failingScopes = new Set<string>()
  const reported = new Set<string>()
  return {
    isFailing: (scope) => failingScopes.has(scope),
    markFailed: (scope) => {
      failingScopes.add(scope)
    },
    markLoaded: (scope) => {
      failingScopes.delete(scope)
    },
    claimReport: (key) => {
      if (reported.has(key)) return false
      reported.add(key)
      return true
    },
    releaseReport: (key) => {
      reported.delete(key)
    },
  }
}
