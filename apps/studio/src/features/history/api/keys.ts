export const historyKeys = {
  all: ["history"] as const,
  agent: (agentId: string) => [...historyKeys.all, agentId] as const,
  conversations: (agentId: string) => [...historyKeys.agent(agentId), "conversations"] as const,
  extractionRuns: (agentId: string) => [...historyKeys.agent(agentId), "extraction-runs"] as const,
  csvExtractionRuns: (agentId: string) =>
    [...historyKeys.agent(agentId), "csv-extraction-runs"] as const,
  /** The sub-sessions of one conversation: under the agent, so its history refreshes them. */
  subSessions: (agentId: string, agentSessionId: string) =>
    [...historyKeys.agent(agentId), "sub-sessions", agentSessionId] as const,
  extractionDocuments: (agentId: string) =>
    [...historyKeys.agent(agentId), "extraction-documents"] as const,
}
