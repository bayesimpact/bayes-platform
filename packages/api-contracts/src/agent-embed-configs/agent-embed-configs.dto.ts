import type { TimeType } from "../generic"

/** How the chat widget is rendered on the host page. Controlled via the data-display-mode attribute on the launcher script tag. */
export type EmbedDisplayMode = "modal" | "drawer"

/**
 * How the agent is integrated outside the platform, which says who checks the allowed origins.
 * - `widget`: the platform's own chat, in a frame on the partner's site or on the public page.
 * - `api`: a chat the partner builds, whose pages call the public API.
 */
export type EmbedIntegrationMode = "widget" | "api"

export type AgentEmbedConfigDto = {
  id: string
  agentId: string
  embedToken: string
  isEnabled: boolean
  integrationMode: EmbedIntegrationMode
  /** Origins (`https://site.example`) allowed to use the agent. Empty: no check. */
  allowedOrigins: string[]
  /** Whether the chat opens as a page of its own, outside a frame, from a link or a QR code. */
  isPublicPageEnabled: boolean
  title: string | null
  logoUrl: string | null
  primaryColor: string | null
  /** Optional notice pinned above the conversation in the public page and widget. */
  bannerText: string | null
  createdAt: TimeType
  updatedAt: TimeType
}

export type UpdateAgentEmbedConfigDto = {
  isEnabled?: boolean
  integrationMode?: EmbedIntegrationMode
  /** Each entry is an origin, `http(s)://host[:port]`, with no path. Anything else is a 400. */
  allowedOrigins?: string[]
  isPublicPageEnabled?: boolean
  title?: string | null
  logoUrl?: string | null
  primaryColor?: string | null
  bannerText?: string | null
}
