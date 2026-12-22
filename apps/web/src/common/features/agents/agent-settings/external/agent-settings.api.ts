import { type AgentSettingsDto, AgentSettingsRoutes } from "@bayes-platform/api-contracts"
import { getAxiosInstance } from "@/external/axios"
import type { AgentSettings } from "../agent-settings.models"
import type { IAgentSettingsSpi } from "../agent-settings.spi"

export default {
  updateOne: async (params, payload) => {
    const axios = getAxiosInstance()
    const response = await axios.patch(AgentSettingsRoutes.updateOne.getPath(params), {
      payload,
    } satisfies typeof AgentSettingsRoutes.updateOne.request)
    return response.data.data
  },
  getAllWithDraft: async (params) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof AgentSettingsRoutes.getAllWithDraft.response>(
      AgentSettingsRoutes.getAllWithDraft.getPath(params),
    )
    return response.data.data.map(toAgentSettings)
  },
  restoreOne: async (params) => {
    const axios = getAxiosInstance()
    const response = await axios.post(
      AgentSettingsRoutes.restoreOne.getPath(sanitizeParams(params)),
    )
    return response.data.data
  },
  archiveOne: async (params) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof AgentSettingsRoutes.archiveOne.response>(
      AgentSettingsRoutes.archiveOne.getPath(sanitizeParams(params)),
    )
    return response.data.data
  },
  setProduction: async (params) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof AgentSettingsRoutes.setProduction.response>(
      AgentSettingsRoutes.setProduction.getPath(sanitizeParams(params)),
    )
    return response.data.data
  },
  createOne: async (params, payload) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof AgentSettingsRoutes.createOne.response>(
      AgentSettingsRoutes.createOne.getPath(sanitizeParams(params)),
      { payload } satisfies typeof AgentSettingsRoutes.createOne.request,
    )
    return response.data.data
  },
} satisfies IAgentSettingsSpi

function sanitizeParams(params: {
  organizationId: string
  projectId: string
  agentId: string
  revision: number
}) {
  return {
    organizationId: String(params.organizationId),
    projectId: String(params.projectId),
    agentId: String(params.agentId),
    ...(params.revision !== undefined ? { revision: String(params.revision) } : {}),
  }
}

const toAgentSettings = (dto: AgentSettingsDto): AgentSettings => ({
  agentId: dto.agentId,
  customModelId: dto.customModelId,
  createdAt: dto.createdAt,
  description: dto.description,
  documentsRagMode: dto.documentsRagMode,
  documentTagIds: dto.documentTagIds,
  documentTagFilter: dto.documentTagFilter,
  embeddingModel: dto.embeddingModel,
  fillFormEnabled: dto.fillFormEnabled,
  priorityCallsEnabled: dto.priorityCallsEnabled,
  greetingMessage: dto.greetingMessage,
  greetingMessagesByLocale: dto.greetingMessagesByLocale ?? null,
  hasCategories: dto.hasCategories,
  id: dto.id,
  instructions: dto.instructions,
  variables: dto.variables,
  isArchived: dto.isArchived,
  isDraft: dto.isDraft,
  isProduction: dto.isProduction,
  mcpServers: dto.mcpServers,
  model: dto.model,
  name: dto.name,
  outputJsonSchema: dto.outputJsonSchema,
  projectAgentSessionCategoryIds: dto.projectAgentSessionCategoryIds,
  resourceLibraryIds: dto.resourceLibraryIds,
  revision: dto.revision,
  providerOptions: dto.providerOptions,
  updatedAt: dto.updatedAt,
  usedProjectAgentSessionCategoryIds: dto.usedProjectAgentSessionCategoryIds,
  memoryMode: dto.memoryMode,
  followUpSuggestionsEnabled: dto.followUpSuggestionsEnabled,
  followUpSuggestionsInstructions: dto.followUpSuggestionsInstructions,
  followUpSuggestionsMax: dto.followUpSuggestionsMax,
  dictationModel: dto.dictationModel,
  dictationCustomModelId: dto.dictationCustomModelId,
  readAloudModel: dto.readAloudModel,
  readAloudCustomModelId: dto.readAloudCustomModelId,
})
