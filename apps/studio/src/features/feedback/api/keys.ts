export const feedbackKeys = {
  all: ["feedback"] as const,
  /** The feedback on the replies of an agent. */
  agent: (agentId: string) => [...feedbackKeys.all, agentId] as const,
}
