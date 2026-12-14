import type {
  AgentModel,
  AgentType,
  BackofficeAgentConfigurationDto,
  BackofficeAgentListFiltersDto,
  DocumentsRagMode,
  EmbedIntegrationMode,
} from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { BUILT_IN_PRESET_SLUGS } from "@/domains/mcp-servers/built-in/built-in-mcp-servers"

/** The model an agent runs: a platform model, or a model its workspace added. */
export type AgentModelRecord = {
  model: AgentModel
  customModelId: string | null
  customModelName: string | null
}

/** An agent as the backoffice lists it, with what its filters read. */
export type BackofficeAgentListRecord = {
  id: string
  name: string
  type: AgentType
  projectId: string
  projectName: string
  createdAt: Date
  isPublished: boolean
  /** Of the revision the backoffice reads. Null without any revision. */
  settings: (AgentModelRecord & { hasDocumentSearch: boolean }) | null
  /** Whether an MCP server other than the built-in ones is enabled. */
  hasMcpServers: boolean
  /** Whether the widget, the API integration or the public page is on. */
  hasIntegration: boolean
}

export type BackofficeAgentModelOptionRecord = AgentModelRecord & { agentCount: number }

type BackofficeAgentListRow = {
  id: string
  name: string
  type: AgentType
  project_id: string | null
  project_name: string | null
  created_at: Date
  is_published: boolean
  model: AgentModel | null
  custom_model_id: string | null
  custom_model_name: string | null
  documents_rag_mode: DocumentsRagMode | null
  has_mcp_servers: boolean
  has_integration: boolean
}

/**
 * The revision the backoffice reads on `agent`: the one in production, else its newest one
 * that is not archived.
 */
const READ_REVISION_SQL = `
  SELECT revision.model, revision.custom_model_id, revision.documents_rag_mode,
    revision.is_production
  FROM agent_settings revision
  WHERE revision.agent_id = agent.id
    AND revision.deleted_at IS NULL
    AND revision.is_archived = false
  ORDER BY revision.is_production DESC, revision.revision DESC
  LIMIT 1`

/**
 * The MCP servers that count for `agent`: enabled, and not one of the built-in ones, whose
 * slugs are `$2`. The platform adds those, nobody chose them for this agent.
 */
const COUNTED_MCP_SERVERS_SQL = `
  FROM agent_mcp_server link
  JOIN mcp_server server ON server.id = link.mcp_server_id
  WHERE link.agent_id = agent.id
    AND link.enabled = true
    AND link.deleted_at IS NULL
    AND server.deleted_at IS NULL
    AND (server.preset_slug IS NULL OR server.preset_slug <> ALL($2::varchar[]))`

/** Whether the embed config of `agent`, joined as `embed`, opens a channel to the outside. */
const HAS_INTEGRATION_SQL = "COALESCE(embed.is_enabled OR embed.is_public_page_enabled, false)"

/** The embed config of `agent`, joined as `embed`. */
const EMBED_JOIN_SQL =
  "LEFT JOIN agent_embed_config embed ON embed.agent_id = agent.id AND embed.deleted_at IS NULL"

/** One row per live agent among the ids of `$1`, with what the list shows and filters on. */
const AGENT_LIST_SQL = `
  SELECT
    agent.id,
    agent.name,
    agent.type,
    agent.created_at,
    project.id AS project_id,
    project.name AS project_name,
    COALESCE(settings.is_production, false) AS is_published,
    settings.model,
    settings.custom_model_id,
    custom_model.name AS custom_model_name,
    settings.documents_rag_mode,
    EXISTS (SELECT 1 ${COUNTED_MCP_SERVERS_SQL}) AS has_mcp_servers,
    ${HAS_INTEGRATION_SQL} AS has_integration
  FROM agent
  LEFT JOIN project ON project.id = agent.project_id
  LEFT JOIN LATERAL (${READ_REVISION_SQL}) settings ON true
  LEFT JOIN custom_model ON custom_model.id = settings.custom_model_id
  ${EMBED_JOIN_SQL}
  WHERE agent.deleted_at IS NULL AND agent.id = ANY($1::uuid[])`

/**
 * How one live agent, of id `$1`, is set up. It reads the same revision, the same MCP servers
 * and the same embed config as the list.
 */
const AGENT_CONFIGURATION_SQL = `
  SELECT
    agent.type,
    COALESCE(settings.is_production, false) AS is_published,
    settings.model,
    settings.custom_model_id,
    custom_model.name AS custom_model_name,
    settings.documents_rag_mode,
    ARRAY(
      SELECT tag.name
      FROM agent_document_tag link
      JOIN document_tag tag ON tag.id = link.document_tag_id
      WHERE link.agent_id = agent.id AND tag.deleted_at IS NULL
      ORDER BY tag.name ASC
    ) AS document_tag_names,
    ARRAY(SELECT server.name ${COUNTED_MCP_SERVERS_SQL} ORDER BY server.name ASC)
      AS mcp_server_names,
    COALESCE(embed.is_enabled, false) AS is_embed_enabled,
    embed.integration_mode,
    COALESCE(embed.is_public_page_enabled, false) AS is_public_page_enabled
  FROM agent
  LEFT JOIN LATERAL (${READ_REVISION_SQL}) settings ON true
  LEFT JOIN custom_model ON custom_model.id = settings.custom_model_id
  ${EMBED_JOIN_SQL}
  WHERE agent.deleted_at IS NULL AND agent.id = $1`

/**
 * What the backoffice reads on agents across workspaces: a read model of its own, in SQL. The
 * backoffice reads the tables itself, as it does for organizations, projects and users, so the
 * search, the filters, the total and the page all run in the database.
 */
@Injectable()
export class BackofficeAgentRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * A page of the agents among `agentIds` for the backoffice list, by name, with the total of
   * those the search and the filters keep.
   */
  async findPage({
    agentIds,
    page,
    limit,
    search,
    filters,
  }: {
    agentIds: readonly string[]
    page: number
    limit: number
    search?: string
    filters: BackofficeAgentListFiltersDto
  }): Promise<{ agents: BackofficeAgentListRecord[]; total: number }> {
    if (agentIds.length === 0) return { agents: [], total: 0 }

    const parameters: unknown[] = [[...agentIds], [...BUILT_IN_PRESET_SLUGS]]
    const addParameter = (value: unknown): string => {
      parameters.push(value)
      return `$${parameters.length}`
    }
    const conditions: string[] = []

    const trimmedSearch = search?.trim().toLowerCase()
    if (trimmedSearch) {
      const pattern = addParameter(`%${trimmedSearch}%`)
      conditions.push(
        `(LOWER(listed.name) LIKE ${pattern} OR LOWER(listed.project_name) LIKE ${pattern} OR CAST(listed.id AS TEXT) LIKE ${pattern})`,
      )
    }
    if (filters.type) conditions.push(`listed.type = ${addParameter(filters.type)}`)
    if (filters.publication) {
      conditions.push(`listed.is_published = ${addParameter(filters.publication === "published")}`)
    }
    if (filters.customModelId) {
      conditions.push(`listed.custom_model_id = ${addParameter(filters.customModelId)}`)
    } else if (filters.model) {
      conditions.push(
        `(listed.model = ${addParameter(filters.model)} AND listed.custom_model_id IS NULL)`,
      )
    }
    if (filters.documentSearch) {
      conditions.push(
        `COALESCE(listed.documents_rag_mode <> 'none', false) = ${addParameter(filters.documentSearch === "with")}`,
      )
    }
    if (filters.mcp) {
      conditions.push(`listed.has_mcp_servers = ${addParameter(filters.mcp === "with")}`)
    }
    if (filters.integration) {
      conditions.push(`listed.has_integration = ${addParameter(filters.integration === "with")}`)
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""
    const manager = this.transactionService.getManager()
    const [countRow]: { total: number }[] = await manager.query(
      `SELECT COUNT(*)::int AS total FROM (${AGENT_LIST_SQL}) listed ${where}`,
      parameters,
    )
    const total = countRow?.total ?? 0
    if (total === 0) return { agents: [], total }

    const pageSize = addParameter(limit)
    const pageOffset = addParameter(page * limit)
    const rows: BackofficeAgentListRow[] = await manager.query(
      `SELECT listed.* FROM (${AGENT_LIST_SQL}) listed ${where}
       ORDER BY listed.name ASC, listed.id ASC
       LIMIT ${pageSize} OFFSET ${pageOffset}`,
      parameters,
    )
    return {
      total,
      agents: rows.map((row) => ({
        id: row.id,
        name: row.name,
        type: row.type,
        projectId: row.project_id ?? "",
        projectName: row.project_name ?? "",
        createdAt: row.created_at,
        isPublished: row.is_published,
        settings:
          row.model && row.documents_rag_mode
            ? {
                model: row.model,
                customModelId: row.custom_model_id,
                customModelName: row.custom_model_name,
                hasDocumentSearch: row.documents_rag_mode !== "none",
              }
            : null,
        hasMcpServers: row.has_mcp_servers,
        hasIntegration: row.has_integration,
      })),
    }
  }

  /** How the agent is set up, or null when no live agent has this id. */
  async findConfiguration(agentId: string): Promise<BackofficeAgentConfigurationDto | null> {
    const rows: {
      type: AgentType
      is_published: boolean
      model: AgentModel | null
      custom_model_id: string | null
      custom_model_name: string | null
      documents_rag_mode: DocumentsRagMode | null
      document_tag_names: string[]
      mcp_server_names: string[]
      is_embed_enabled: boolean
      integration_mode: EmbedIntegrationMode | null
      is_public_page_enabled: boolean
    }[] = await this.transactionService
      .getManager()
      .query(AGENT_CONFIGURATION_SQL, [agentId, [...BUILT_IN_PRESET_SLUGS]])
    const row = rows[0]
    if (!row) return null
    return {
      type: row.type,
      isPublished: row.is_published,
      settings:
        row.model && row.documents_rag_mode
          ? {
              model: row.model,
              customModelId: row.custom_model_id,
              customModelName: row.custom_model_name,
              documentsRagMode: row.documents_rag_mode,
              documentTagNames: row.document_tag_names,
            }
          : null,
      mcpServerNames: row.mcp_server_names,
      integrationMode: row.is_embed_enabled ? row.integration_mode : null,
      isPublicPageEnabled: row.is_public_page_enabled,
    }
  }

  /** The models the agents among `agentIds` run, with how many agents run each, most used first. */
  async countModels(agentIds: readonly string[]): Promise<BackofficeAgentModelOptionRecord[]> {
    if (agentIds.length === 0) return []
    const rows: {
      model: AgentModel
      custom_model_id: string | null
      custom_model_name: string | null
      agent_count: number
    }[] = await this.transactionService.getManager().query(
      `SELECT listed.model, listed.custom_model_id, listed.custom_model_name,
         COUNT(*)::int AS agent_count
       FROM (${AGENT_LIST_SQL}) listed
       WHERE listed.model IS NOT NULL
       GROUP BY listed.model, listed.custom_model_id, listed.custom_model_name
       ORDER BY agent_count DESC, listed.model ASC, listed.custom_model_name ASC`,
      [[...agentIds], [...BUILT_IN_PRESET_SLUGS]],
    )
    return rows.map((row) => ({
      model: row.model,
      customModelId: row.custom_model_id,
      customModelName: row.custom_model_name,
      agentCount: row.agent_count,
    }))
  }
}
