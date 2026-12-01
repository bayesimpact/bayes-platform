import { hasOwnKey } from "@bayes-platform/frontend-lib"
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

/**
 * The tab the panel shows: the one the URL names when the agent has it, else the first one. A
 * tab that waits for its list (the categories, the MCP servers) shows once the list opens it.
 */
export function shownTabOf(tabs: SettingsTab[], asked: string | undefined): SettingsTab {
  return tabs.find((tab) => tab === asked) ?? "general"
}

/** The tabs the editor of apps/web's Studio names otherwise in its `?tab=` links. */
const TABS_OF_OLD_NAMES = {
  mcpServers: "mcp",
  orchestration: "subAgents",
} satisfies Record<string, SettingsTab>

/**
 * The tab a link to the editor of apps/web's Studio (`/edit?tab=`) asks for, under its name
 * here. The other tabs keep their name, and a name no tab has is left to `shownTabOf`.
 */
export function tabOfOldEditorLink(tab: string | undefined): string | undefined {
  return tab !== undefined && hasOwnKey(TABS_OF_OLD_NAMES, tab) ? TABS_OF_OLD_NAMES[tab] : tab
}
