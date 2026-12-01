import type {
  EmbedIntegrationMode as EmbedIntegrationModeDto,
  TimeType,
} from "@bayes-platform/api-contracts"

/** The platform's widget, or a chat the partner builds on the public API. */
export type EmbedIntegrationMode = EmbedIntegrationModeDto

export type AgentEmbedConfig = {
  id: string
  agentId: string
  embedToken: string
  isEnabled: boolean
  /** The platform's chat in a frame (`widget`), or a chat the partner builds on the API (`api`). */
  integrationMode: EmbedIntegrationMode
  /** Sites allowed to use the agent, as origins. Empty: no check. */
  allowedOrigins: string[]
  /** Whether the chat opens as a page of its own, from a link or a QR code. */
  isPublicPageEnabled: boolean
  title: string | null
  logoUrl: string | null
  primaryColor: string | null
  bannerText: string | null
  createdAt: TimeType
  updatedAt: TimeType
}
