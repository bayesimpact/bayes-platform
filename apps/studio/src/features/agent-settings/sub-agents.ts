import { hasOwnKey } from "@bayes-platform/frontend-lib"
import type { SubAgentInputDto } from "@bayes-platform/studio-contracts"

/** An agent another agent of its project can call. */
export type SubAgentCandidate = {
  id: string
  name: string
  /** Whether the agent was saved at least once: the orchestrator only gets one that was. */
  isPublished: boolean
}

/** The longest tool name the API takes. */
const TOOL_NAME_MAX_LENGTH = 64

/** The letters Unicode does not split into a base letter and an accent, as a tool name spells them. */
const LETTERS_WITHOUT_DECOMPOSITION = { æ: "ae", œ: "oe", ø: "o", ß: "ss" }

/**
 * The tool name a sub-agent starts with, as the Studio of apps/web builds it: `ask_`, then its
 * agent's name in lower case, the accents taken off rather than lost, with `_` between the words.
 * "Grand âge" gives `ask_grand_age`. A name longer than the API takes is cut to what it takes.
 */
export function defaultToolNameOf(agentName: string): string {
  const slug = agentName
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[æœøß]/g, (letter) =>
      hasOwnKey(LETTERS_WITHOUT_DECOMPOSITION, letter)
        ? LETTERS_WITHOUT_DECOMPOSITION[letter]
        : letter,
    )
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
  return `ask_${slug || "sub_agent"}`.slice(0, TOOL_NAME_MAX_LENGTH).replace(/_+$/, "")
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
