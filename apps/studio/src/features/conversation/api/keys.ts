export const playgroundKeys = {
  all: ["playground"] as const,
  /** The versions of an agent's settings, the draft included. */
  versions: (agentId: string) => [...playgroundKeys.all, "versions", agentId] as const,
  /** The settings revision that wrote each message of a conversation. */
  messageRevisions: (agentSessionId: string) =>
    [...playgroundKeys.all, "message-revisions", agentSessionId] as const,
}
