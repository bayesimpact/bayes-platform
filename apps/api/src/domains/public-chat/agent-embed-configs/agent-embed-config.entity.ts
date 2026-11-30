import type { EmbedIntegrationMode } from "@bayes-platform/api-contracts"
import { Column, JoinColumn, ManyToOne, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import { Agent } from "@/domains/agents/agent.entity"

@ConnectEntity("agent_embed_config", "agentId")
export class AgentEmbedConfig extends ConnectEntityBase {
  @Column({ type: "uuid", name: "agent_id", unique: true })
  agentId!: string

  @Column({ type: "uuid", name: "embed_token", unique: true })
  embedToken!: string

  @Column({ type: "boolean", name: "is_enabled", default: false })
  isEnabled!: boolean

  /** Who checks `allowedOrigins`: the browser on the framing site (widget) or the API (api). */
  @Column({ type: "varchar", name: "integration_mode", length: 20, default: "widget" })
  integrationMode!: EmbedIntegrationMode

  @Column({ type: "jsonb", name: "allowed_origins", default: [] })
  allowedOrigins!: string[]

  /** Whether the chat opens outside a frame, from a link or a QR code. */
  @Column({ type: "boolean", name: "is_public_page_enabled", default: false })
  isPublicPageEnabled!: boolean

  @Column({ type: "text", name: "title", nullable: true, default: null })
  title!: string | null

  @Column({ type: "text", name: "logo_url", nullable: true, default: null })
  logoUrl!: string | null

  @Column({ type: "varchar", name: "primary_color", length: 20, nullable: true, default: null })
  primaryColor!: string | null

  /** Optional notice pinned above the conversation (e.g. "Test version, staff only"). */
  @Column({ type: "text", name: "banner_text", nullable: true, default: null })
  bannerText!: string | null

  @ManyToOne(() => Agent, { onDelete: "CASCADE" })
  @JoinColumn({ name: "agent_id" })
  agent!: Relation<Agent>
}
