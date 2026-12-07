import type {
  AgentModel,
  AgentType,
  BackofficeAgentListFiltersDto,
  DocumentsRagMode,
  EmbedIntegrationMode,
} from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
import type { Repository, SelectQueryBuilder } from "typeorm"
import { ALL_ENTITIES } from "@/common/all-entities"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { BUILT_IN_PRESET_SLUGS } from "@/domains/mcp-servers/built-in/built-in-mcp-servers"
import { Agent } from "./agent.entity"

export type AgentSummary = {
  id: string
  name: string
  type: AgentType
}

/** What a copy takes from an agent besides its settings: its type, document tags and libraries. */
export type AgentDuplicationSource = AgentSummary & {
  documentTagIds: string[]
  resourceLibraryIds: string[]
}

export type CreateAgentFields = {
  name: string
  type: AgentType
  documentTagIds: string[]
  resourceLibraryIds: string[]
}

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
  /** Of the revision in production, else of the latest revision. Null without any revision. */
  settings: (AgentModelRecord & { hasDocumentSearch: boolean }) | null
  /** Whether an MCP server other than the built-in ones is enabled. */
  hasMcpServers: boolean
  /** Whether the widget, the API integration or the public page is on. */
  hasIntegration: boolean
}

/** How an agent is set up, as its page in the backoffice shows it. */
export type BackofficeAgentConfigurationRecord = {
  type: AgentType
  isPublished: boolean
  /** Of the revision in production, else of the latest revision. Null without any revision. */
  settings:
    | (AgentModelRecord & { documentsRagMode: DocumentsRagMode; documentTagNames: string[] })
    | null
  /** The enabled MCP servers, built-in ones left out. */
  mcpServerNames: string[]
  /** The integration that is on, the widget or the API. Null when none is. */
  integrationMode: EmbedIntegrationMode | null
  isPublicPageEnabled: boolean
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
 * One row per live agent among the ids of `$1`, with the settings of its revision in production
 * (its latest revision when none is), whether it has an enabled MCP server other than the built-in ones
 * of `$2`, and whether its embed config opens a channel.
 */
const BACKOFFICE_AGENT_LIST_SQL = `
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
    EXISTS (
      SELECT 1
      FROM agent_mcp_server link
      JOIN mcp_server server ON server.id = link.mcp_server_id
      WHERE link.agent_id = agent.id
        AND link.enabled = true
        AND link.deleted_at IS NULL
        AND server.deleted_at IS NULL
        AND (server.preset_slug IS NULL OR server.preset_slug <> ALL($2::varchar[]))
    ) AS has_mcp_servers,
    COALESCE(embed.is_enabled OR embed.is_public_page_enabled, false) AS has_integration
  FROM agent
  LEFT JOIN project ON project.id = agent.project_id
  LEFT JOIN LATERAL (
    SELECT revision.model, revision.custom_model_id, revision.documents_rag_mode,
      revision.is_production
    FROM agent_settings revision
    WHERE revision.agent_id = agent.id AND revision.deleted_at IS NULL
    ORDER BY revision.is_production DESC, revision.is_archived ASC, revision.revision DESC
    LIMIT 1
  ) settings ON true
  LEFT JOIN custom_model ON custom_model.id = settings.custom_model_id
  LEFT JOIN agent_embed_config embed ON embed.agent_id = agent.id AND embed.deleted_at IS NULL
  WHERE agent.deleted_at IS NULL AND agent.id = ANY($1::uuid[])`

@Injectable()
export class AgentRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** The agent of the project with the document tags and libraries a copy takes over, or null. */
  async findDuplicationSource(
    connectScope: RequiredConnectScope,
    agentId: string,
  ): Promise<AgentDuplicationSource | null> {
    const [agent] = await this.connectRepo().find(connectScope, {
      where: { id: agentId },
      relations: { documentTags: true, resourceLibraries: true },
    })
    if (!agent) return null
    return {
      id: agent.id,
      name: agent.name,
      type: agent.type,
      documentTagIds: agent.documentTags
        .filter((documentTag) => documentTag.deletedAt === null)
        .map((documentTag) => documentTag.id),
      resourceLibraryIds: agent.resourceLibraries
        .filter((resourceLibrary) => resourceLibrary.deletedAt === null)
        .map((resourceLibrary) => resourceLibrary.id),
    }
  }

  /** A new agent of the project, linked to document tags and resource libraries of that project. */
  async createAgent(connectScope: RequiredConnectScope, fields: CreateAgentFields): Promise<Agent> {
    return this.connectRepo().createAndSave(connectScope, {
      name: fields.name,
      type: fields.type,
      documentTags: fields.documentTagIds.map((documentTagId) => ({ id: documentTagId })),
      resourceLibraries: fields.resourceLibraryIds.map((resourceLibraryId) => ({
        id: resourceLibraryId,
      })),
    })
  }

  async findSummariesByProject(projectId: string): Promise<AgentSummary[]> {
    return this.repo().find({
      where: { projectId },
      select: { id: true, name: true, type: true },
      order: { createdAt: "ASC" },
    })
  }

  /**
   * Published conversation agents of the project among `agentIds`, in creation order. An agent
   * that was never published, such as a fresh copy, is left out.
   */
  async findConversationSummariesByIds(
    projectId: string,
    agentIds: readonly string[],
  ): Promise<AgentSummary[]> {
    if (agentIds.length === 0) return []
    return this.productionConversationAgents(projectId)
      .andWhere("agent.id IN (:...agentIds)", { agentIds: [...agentIds] })
      .orderBy("agent.createdAt", "ASC")
      .getMany()
  }

  /** The published conversation agent with this id in the project, or null. */
  async findConversationSummaryInProject(
    projectId: string,
    agentId: string,
  ): Promise<AgentSummary | null> {
    return this.productionConversationAgents(projectId)
      .andWhere("agent.id = :agentId", { agentId })
      .getOne()
  }

  /** The organization and project of a live agent, or null when it does not exist. */
  async findScopeById(
    agentId: string,
  ): Promise<{ organizationId: string; projectId: string } | null> {
    const agent = await this.repo().findOne({
      where: { id: agentId },
      select: { id: true, organizationId: true, projectId: true },
    })
    return agent ? { organizationId: agent.organizationId, projectId: agent.projectId } : null
  }

  /** The agent's name, type, organization and project, or null. */
  async findSummaryWithScopeById(
    agentId: string,
  ): Promise<(AgentSummary & { organizationId: string; projectId: string }) | null> {
    return this.repo().findOne({
      where: { id: agentId },
      select: { id: true, name: true, type: true, organizationId: true, projectId: true },
    })
  }

  /**
   * A page of the agents among `agentIds` for the backoffice list, by name, with the total of
   * those the search and the filters keep.
   */
  async findBackofficePage({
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
      `SELECT COUNT(*)::int AS total FROM (${BACKOFFICE_AGENT_LIST_SQL}) listed ${where}`,
      parameters,
    )
    const total = countRow?.total ?? 0
    if (total === 0) return { agents: [], total }

    const pageSize = addParameter(limit)
    const pageOffset = addParameter(page * limit)
    const rows: BackofficeAgentListRow[] = await manager.query(
      `SELECT listed.* FROM (${BACKOFFICE_AGENT_LIST_SQL}) listed ${where}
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
  async findBackofficeConfiguration(
    agentId: string,
  ): Promise<BackofficeAgentConfigurationRecord | null> {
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
    }[] = await this.transactionService.getManager().query(
      `SELECT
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
         ARRAY(
           SELECT server.name
           FROM agent_mcp_server link
           JOIN mcp_server server ON server.id = link.mcp_server_id
           WHERE link.agent_id = agent.id
             AND link.enabled = true
             AND link.deleted_at IS NULL
             AND server.deleted_at IS NULL
             AND (server.preset_slug IS NULL OR server.preset_slug <> ALL($2::varchar[]))
           ORDER BY server.name ASC
         ) AS mcp_server_names,
         COALESCE(embed.is_enabled, false) AS is_embed_enabled,
         embed.integration_mode,
         COALESCE(embed.is_public_page_enabled, false) AS is_public_page_enabled
       FROM agent
       LEFT JOIN LATERAL (
         SELECT revision.model, revision.custom_model_id, revision.documents_rag_mode,
           revision.is_production
         FROM agent_settings revision
         WHERE revision.agent_id = agent.id AND revision.deleted_at IS NULL
         ORDER BY revision.is_production DESC, revision.is_archived ASC, revision.revision DESC
         LIMIT 1
       ) settings ON true
       LEFT JOIN custom_model ON custom_model.id = settings.custom_model_id
       LEFT JOIN agent_embed_config embed
         ON embed.agent_id = agent.id AND embed.deleted_at IS NULL
       WHERE agent.deleted_at IS NULL AND agent.id = $1`,
      [agentId, [...BUILT_IN_PRESET_SLUGS]],
    )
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
  async countBackofficeModels(
    agentIds: readonly string[],
  ): Promise<BackofficeAgentModelOptionRecord[]> {
    if (agentIds.length === 0) return []
    const rows: {
      model: AgentModel
      custom_model_id: string | null
      custom_model_name: string | null
      agent_count: number
    }[] = await this.transactionService.getManager().query(
      `SELECT listed.model, listed.custom_model_id, listed.custom_model_name,
         COUNT(*)::int AS agent_count
       FROM (${BACKOFFICE_AGENT_LIST_SQL}) listed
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

  async findIdsByProject(projectId: string): Promise<string[]> {
    const agents = await this.repo().find({
      where: { projectId },
      select: { id: true },
    })
    return agents.map((agent) => agent.id)
  }

  async softDelete(agentId: string): Promise<void> {
    const entityManager = this.transactionService.getManager()

    for (const entity of ALL_ENTITIES) {
      const hasAgentId = entityManager.connection
        .getMetadata(entity)
        .columns.some((column) => column.propertyName === "agentId")
      if (hasAgentId) {
        await entityManager.softDelete(entity, { agentId })
      }
    }

    await entityManager.softDelete(Agent, { id: agentId })
  }

  private repo(): Repository<Agent> {
    return this.transactionService.getManager().getRepository(Agent)
  }

  /** Conversation agents of the project with a revision in production, as id, name and type. */
  private productionConversationAgents(projectId: string): SelectQueryBuilder<Agent> {
    return this.repo()
      .createQueryBuilder("agent")
      .select(["agent.id", "agent.name", "agent.type"])
      .where("agent.projectId = :projectId", { projectId })
      .andWhere("agent.type = :type", { type: "conversation" })
      .andWhere(
        `EXISTS (SELECT 1 FROM agent_settings production
          WHERE production.agent_id = agent.id
            AND production.is_production = true
            AND production.deleted_at IS NULL)`,
      )
  }

  private connectRepo(): ConnectRepository<Agent> {
    return new ConnectRepository(this.repo(), "agents")
  }
}
