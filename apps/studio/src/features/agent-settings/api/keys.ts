export const agentSettingsKeys = {
  all: ["agent-settings"] as const,
  /** The model catalog of a project. */
  models: (projectId: string) => [...agentSettingsKeys.all, "models", projectId] as const,
  documentTags: (projectId: string) =>
    [...agentSettingsKeys.all, "document-tags", projectId] as const,
  resourceLibraries: (projectId: string) =>
    [...agentSettingsKeys.all, "resource-libraries", projectId] as const,
  embeddingModels: (projectId: string) =>
    [...agentSettingsKeys.all, "embedding-models", projectId] as const,
  sessionCategories: (projectId: string) =>
    [...agentSettingsKeys.all, "session-categories", projectId] as const,
  mcpServers: (projectId: string) => [...agentSettingsKeys.all, "mcp-servers", projectId] as const,
  mcpServerInspection: (mcpServerId: string) =>
    [...agentSettingsKeys.all, "mcp-server-inspection", mcpServerId] as const,
  subAgents: (agentId: string) => [...agentSettingsKeys.all, "sub-agents", agentId] as const,
  embedConfig: (agentId: string) => [...agentSettingsKeys.all, "embed-config", agentId] as const,
}
