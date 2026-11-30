import {
  AGENT_EMBED_FEATURE_FLAG,
  AGENT_MCP_FEATURE_FLAG,
  AGENT_ORCHESTRATION_FEATURE_FLAG,
  type AgentTypeDto,
} from "@bayes-platform/studio-contracts"

/** A tab of the settings panel. */
export type SettingsTab =
  | "general"
  | "model"
  | "sources"
  | "tools"
  | "output"
  | "mcp"
  | "subAgents"
  | "categories"
  | "embed"

/**
 * The tabs an agent's settings show, in their order, as the editor of apps/web chooses them: a
 * conversation agent has its sources, its tools, its categories, and with the project's features
 * its sub-agents and its embedding; an extraction agent has its output. MCP servers follow the
 * project's feature for both.
 */
export function settingsTabsOf(agentType: AgentTypeDto, featureFlags: string[]): SettingsTab[] {
  const has = (flag: string) => featureFlags.includes(flag)
  const isConversation = agentType === "conversation"
  return [
    "general",
    "model",
    ...(isConversation ? (["sources", "tools"] as const) : (["output"] as const)),
    ...(has(AGENT_MCP_FEATURE_FLAG) ? (["mcp"] as const) : []),
    ...(isConversation && has(AGENT_ORCHESTRATION_FEATURE_FLAG) ? (["subAgents"] as const) : []),
    ...(isConversation ? (["categories"] as const) : []),
    ...(isConversation && has(AGENT_EMBED_FEATURE_FLAG) ? (["embed"] as const) : []),
  ]
}
