import type { AgentSettingsDto } from "@bayes-platform/api-contracts"
import type { Agent } from "../agent.entity"
import type { AgentSettings } from "./agent-settings.entity"

export function toAgentSettingsDto({
  agent,
  agentSettings,
}: {
  agent: Agent
  agentSettings: AgentSettings
}): AgentSettingsDto {
  const documentTagIds = agent.documentTags?.map((tag) => tag.id) || []

  const hasCategories = (agent.sessionCategories?.length ?? 0) > 0

  const mcpServers = (agent.agentMcpServers ?? []).map((agentMcpServer) => ({
    id: agentMcpServer.mcpServer.id,
    name: agentMcpServer.mcpServer.name,
    enabled: agentMcpServer.enabled,
  }))

  const projectAgentSessionCategoryIds = (agent.sessionCategories ?? [])
    .map((category) => category.projectAgentSessionCategoryId)
    .filter(
      (projectAgentSessionCategoryId): projectAgentSessionCategoryId is string =>
        projectAgentSessionCategoryId !== null,
    )

  const resourceLibraryIds = agent.resourceLibraries?.map((library) => library.id) || []

  const usedProjectAgentSessionCategoryIds = (agent.sessionCategories ?? [])
    .filter((category) => (category.conversationSessionCategories?.length ?? 0) > 0)
    .map((category) => category.projectAgentSessionCategoryId)
    .filter(
      (projectAgentSessionCategoryId): projectAgentSessionCategoryId is string =>
        projectAgentSessionCategoryId !== null,
    )

  return {
    agentId: agentSettings.agentId,
    createdAt: agentSettings.createdAt.getTime(),
    description: agentSettings.revisionDesc,
    documentsRagMode: agentSettings.documentsRagMode,
    documentTagIds,
    documentTagFilter: agentSettings.documentTagFilter
      ? {
          tagIds: agentSettings.documentTagFilter.tagIds,
          defaultTagId: agentSettings.documentTagFilter.defaultTagId ?? null,
        }
      : null,
    embeddingModel: agentSettings.embeddingModel,
    fillFormEnabled: agentSettings.fillFormEnabled,
    priorityCallsEnabled: agentSettings.priorityCallsEnabled,
    customModelId: agentSettings.customModelId ?? null,
    greetingMessage: agentSettings.greetingMessage ?? undefined,
    greetingMessagesByLocale: agentSettings.greetingMessagesByLocale ?? null,
    hasCategories,
    id: agentSettings.id,
    instructions: agentSettings.instructions,
    variables: agentSettings.variables,
    isArchived: agentSettings.isArchived,
    isDraft: agentSettings.isDraft,
    isProduction: agentSettings.isProduction,
    mcpServers,
    model: agentSettings.model,
    name: agentSettings.revisionName,
    outputJsonSchema: agentSettings.outputJsonSchema ?? undefined,
    projectAgentSessionCategoryIds,
    resourceLibraryIds,
    revision: agentSettings.revision,
    updatedAt: agentSettings.updatedAt.getTime(),
    usedProjectAgentSessionCategoryIds,
    memoryMode: agentSettings.memoryMode,
    followUpSuggestionsEnabled: agentSettings.followUpSuggestionsEnabled,
    followUpSuggestionsInstructions: agentSettings.followUpSuggestionsInstructions,
    followUpSuggestionsMax: agentSettings.followUpSuggestionsMax,
    providerOptions: agentSettings.providerOptions,
    dictationModel: agentSettings.dictationModel ?? null,
    dictationCustomModelId: agentSettings.dictationCustomModelId ?? null,
    readAloudModel: agentSettings.readAloudModel ?? null,
    readAloudCustomModelId: agentSettings.readAloudCustomModelId ?? null,
  }
}
