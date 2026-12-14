import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { ProjectModel } from "./project-model.entity"

export type ProjectModelRecord = { model: string; enabled: boolean; locations: string[] | null }

/** A version of an agent (draft, saved or archived) that picked a zone for a model. */
export type AgentRevisionLocationRecord = {
  agentId: string
  agentName: string
  revision: number
  revisionName: string | null
  isDraft: boolean
  isProduction: boolean
  isArchived: boolean
  location: string
}

@Injectable()
export class ProjectModelRepository {
  constructor(private readonly transactionService: TransactionService) {}

  async findByProject(projectId: string): Promise<ProjectModelRecord[]> {
    const rows = await this.repo().find({ where: { projectId }, order: { model: "ASC" } })
    return rows.map((row) => ({ model: row.model, enabled: row.enabled, locations: row.locations }))
  }

  async findOne(params: { projectId: string; model: string }): Promise<ProjectModelRecord | null> {
    const row = await this.repo().findOne({
      where: { projectId: params.projectId, model: params.model },
    })
    return row ? { model: row.model, enabled: row.enabled, locations: row.locations } : null
  }

  async upsert(params: {
    projectId: string
    model: string
    enabled: boolean
    locations: string[] | null
  }): Promise<void> {
    await this.repo().upsert(
      {
        projectId: params.projectId,
        model: params.model,
        enabled: params.enabled,
        locations: params.locations,
      },
      { conflictPaths: ["projectId", "model"] },
    )
  }

  async deleteOne(params: { projectId: string; model: string }): Promise<void> {
    await this.repo().delete({ projectId: params.projectId, model: params.model })
  }

  /**
   * Every version of the workspace's agents that runs the model in a zone it picked: draft, saved
   * and archived ones, since any of them can go back to production. A version on a model the
   * workspace added is left out: its calls go to that model's server, in no zone.
   */
  async findRevisionLocations(params: {
    projectId: string
    model: string
  }): Promise<AgentRevisionLocationRecord[]> {
    return this.transactionService.getManager().query(
      `SELECT settings.agent_id AS "agentId", agent.name AS "agentName",
              settings.revision AS "revision", settings.revision_name AS "revisionName",
              settings.is_draft AS "isDraft", settings.is_production AS "isProduction",
              settings.is_archived AS "isArchived",
              settings.provider_options #>> '{providerOptions,vertex,location}' AS "location"
         FROM "agent_settings" AS settings
         JOIN "agent" AS agent ON agent.id = settings.agent_id
         WHERE settings.project_id = $1 AND settings.model = $2
           AND settings.custom_model_id IS NULL
           AND settings.deleted_at IS NULL AND agent.deleted_at IS NULL
           AND settings.provider_options #>> '{providerOptions,vertex,location}' IS NOT NULL
         ORDER BY agent.name, settings.agent_id, settings.revision`,
      [params.projectId, params.model],
    )
  }

  /** Whether a live workspace has this id, so no row is written for a missing one. */
  async projectExists(projectId: string): Promise<boolean> {
    const rows: unknown[] = await this.transactionService
      .getManager()
      .query(`SELECT 1 FROM "project" WHERE "id" = $1 AND "deleted_at" IS NULL`, [projectId])
    return rows.length > 0
  }

  private repo(): Repository<ProjectModel> {
    return this.transactionService.getManager().getRepository(ProjectModel)
  }
}
