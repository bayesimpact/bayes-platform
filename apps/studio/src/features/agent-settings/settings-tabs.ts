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

/** What the agent's project holds, which opens some tabs. */
export type SettingsTabsProject = {
  featureFlags: string[]
  /** Whether the project sorts its conversations in categories. */
  hasCategories: boolean
  /** Whether the project has an MCP server this agent may turn on. */
  hasMcpServers: boolean
}

/**
 * The MCP servers of a project an agent may turn on. The servers the platform provides attach
 * what they make to a reply of a conversation, which an extraction does not have: an extraction
 * agent gets the project's own servers alone.
 */
export function mcpServersFor<TServer extends { isBuiltIn: boolean }>(
  agentType: AgentTypeDto,
  servers: TServer[],
): TServer[] {
  return agentType === "conversation" ? servers : servers.filter((server) => !server.isBuiltIn)
}

/**
 * The tabs an agent's settings show, in their order, as the editor of apps/web chooses them:
 * those saved to the draft first, then those that apply at once. A conversation agent has its
 * sources, its tools, and its categories in a project that has some; an extraction agent has its
 * output. MCP servers show for both once the project has one the agent may use. Sub-agents and
 * the embedding follow the project's features, for a conversation agent.
 */
export function settingsTabsOf(
  agentType: AgentTypeDto,
  project: SettingsTabsProject,
): SettingsTab[] {
  const has = (flag: string) => project.featureFlags.includes(flag)
  const isConversation = agentType === "conversation"
  return [
    "general",
    "model",
    ...(isConversation ? (["sources", "tools"] as const) : (["output"] as const)),
    ...(isConversation && project.hasCategories ? (["categories"] as const) : []),
    ...(has(AGENT_MCP_FEATURE_FLAG) && project.hasMcpServers ? (["mcp"] as const) : []),
    ...(isConversation && has(AGENT_ORCHESTRATION_FEATURE_FLAG) ? (["subAgents"] as const) : []),
    ...(isConversation && has(AGENT_EMBED_FEATURE_FLAG) ? (["embed"] as const) : []),
  ]
}
