import type { SubAgentInputDto } from "@bayes-platform/studio-contracts"

/** An agent another agent of its project can call. */
export type SubAgentCandidate = {
  id: string
  name: string
  /** Whether the agent was saved at least once: the orchestrator only gets one that was. */
  isPublished: boolean
}

/**
 * The tool name a sub-agent starts with: its agent's name in the letters a tool name takes, the
 * accents taken off rather than lost.
 */
export function defaultToolNameOf(agentName: string): string {
  const plain = agentName
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()
    .slice(0, 64)
  return plain || "agent"
}

/** A sub-agent just added: a tool the agent calls for one exchange, on at once. */
export function newSubAgent(candidate: SubAgentCandidate, description: string): SubAgentInputDto {
  return {
    childAgentId: candidate.id,
    toolName: defaultToolNameOf(candidate.name),
    description,
    enabled: true,
    mode: "relay",
  }
}
