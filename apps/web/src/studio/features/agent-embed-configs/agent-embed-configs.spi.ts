import type { EmbedIntegrationMode } from "@bayes-platform/api-contracts"
import type { AgentEmbedConfig } from "./agent-embed-configs.models"

export interface IAgentEmbedConfigsSpi {
  getOne: (params: {
    organizationId: string
    projectId: string
    agentId: string
  }) => Promise<AgentEmbedConfig>
  updateOne: (
    params: { organizationId: string; projectId: string; agentId: string },
    payload: {
      isEnabled?: boolean
      integrationMode?: EmbedIntegrationMode
      allowedOrigins?: string[]
      isPublicPageEnabled?: boolean
      title?: string | null
      logoUrl?: string | null
      primaryColor?: string | null
      bannerText?: string | null
    },
  ) => Promise<void>
}
