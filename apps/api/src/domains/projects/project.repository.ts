import type { ConversationStorageDto, FeatureFlagKey } from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
import { In, type Repository } from "typeorm"
import { ALL_ENTITIES } from "@/common/all-entities"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { LLMFeatures } from "@/common/interfaces/llm-provider.interface"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { findProjectAgentSessionCategoryIdsInUse } from "@/domains/agents/session-categories/project-agent-session-category-usage"
import { Project } from "./project.entity"
import { ProjectModel } from "./project.model"

/** Persisted project row, for when permissions are not resolvable yet. */
export type ProjectRecord = {
  id: string
  organizationId: string
  name: string
  createdAt: Date
  updatedAt: Date
  conversationRetentionDays: number
  conversationStorage: ConversationStorageDto
}

@Injectable()
export class ProjectRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** Hydrates the projects of the map keys as models carrying their permissions. */
  async findAllByIds(permissionsByProjectId: Map<string, string[]>): Promise<ProjectModel[]> {
    const projectIds = [...permissionsByProjectId.keys()]
    if (projectIds.length === 0) {
      return []
    }

    const projects = await this.repo().find({
      where: { id: In(projectIds) },
      relations: { featureFlags: true, projectAgentSessionCategories: true },
      order: { createdAt: "DESC" },
    })

    return this.toModels(projects, permissionsByProjectId)
  }

  /** Same as findAllByIds, restricted to the projects of one organization. */
  async findAllByOrganizationIdAndIds(
    organizationId: string,
    permissionsByProjectId: Map<string, string[]>,
  ): Promise<ProjectModel[]> {
    const projectIds = [...permissionsByProjectId.keys()]
    if (projectIds.length === 0) {
      return []
    }

    const projects = await this.repo().find({
      where: { organizationId, id: In(projectIds) },
      relations: { featureFlags: true, projectAgentSessionCategories: true },
      order: { createdAt: "DESC" },
    })

    return this.toModels(projects, permissionsByProjectId)
  }

  private async toModels(
    projects: Project[],
    permissionsByProjectId: Map<string, string[]>,
  ): Promise<ProjectModel[]> {
    const categoryIds = projects.flatMap((project) =>
      (project.projectAgentSessionCategories ?? []).map((category) => category.id),
    )
    const categoryIdsInUse = await findProjectAgentSessionCategoryIdsInUse(
      this.transactionService.getManager(),
      categoryIds,
    )
    return projects.map((project) =>
      ProjectModel.fromEntity(
        project,
        permissionsByProjectId.get(project.id) ?? [],
        categoryIdsInUse,
      ),
    )
  }

  async createProject(params: { organizationId: string; name: string }): Promise<ProjectRecord> {
    const saved = await this.repo().save(this.repo().create(params))
    return this.toRecord(saved)
  }

  /** Returns null when the project does not exist. An absent retention field leaves its column untouched. */
  async updateProject(
    projectId: string,
    updates: {
      name: string
      conversationRetentionDays?: number
      conversationStorage?: ConversationStorageDto
    },
  ): Promise<ProjectRecord | null> {
    const project = await this.repo().findOne({ where: { id: projectId } })
    if (!project) {
      return null
    }

    project.name = updates.name
    if (updates.conversationRetentionDays !== undefined) {
      project.conversationRetentionDays = updates.conversationRetentionDays
    }
    if (updates.conversationStorage !== undefined) {
      project.conversationStorage = updates.conversationStorage
    }
    const saved = await this.repo().save(project)
    return this.toRecord(saved)
  }

  /**
   * Gives the counters-only rule to the public conversations the project still keeps: the next
   * sweep erases their text. Written by table name, the PublicAgentSession entity belongs to
   * another domain.
   */
  async applyCountersOnlyToKeptConversations(projectId: string): Promise<void> {
    await this.transactionService.getManager().query(
      `UPDATE "public_agent_session"
      SET "counters_only" = true
      WHERE "project_id" = $1 AND "purged_at" IS NULL AND NOT "counters_only"`,
      [projectId],
    )
  }

  async getLlmFeatures(connectScope: RequiredConnectScope): Promise<LLMFeatures> {
    const priorityCalls = await this.isFeatureEnabled({
      projectId: connectScope.projectId,
      feature: "llm-priority-calls",
    })
    const flexWorkers = await this.isFeatureEnabled({
      projectId: connectScope.projectId,
      feature: "llm-flex-workers",
    })
    return {
      priorityCalls,
      flexWorkers: flexWorkers && process.env.LLM_WORKERS_ENABLE_LOW_PRIORITY_MODE === "true",
    }
  }
  /** Queried through the featureFlags relation to keep this repository on the Project entity only. */
  async isFeatureEnabled({
    projectId,
    feature,
  }: {
    projectId: string
    feature: string
  }): Promise<boolean> {
    return this.repo().exists({
      where: { id: projectId, featureFlags: { featureFlagKey: feature, enabled: true } },
    })
  }

  /** Keys of the project's enabled feature flags, empty when the project does not exist. */
  async listEnabledFeatures(projectId: string): Promise<FeatureFlagKey[]> {
    const project = await this.repo().findOne({
      where: { id: projectId },
      relations: { featureFlags: true },
    })
    return (project?.featureFlags ?? [])
      .filter((featureFlag) => featureFlag.enabled)
      .map((featureFlag) => featureFlag.featureFlagKey as FeatureFlagKey)
  }

  async softDelete(projectId: string): Promise<void> {
    const entityManager = this.transactionService.getManager()

    for (const entity of ALL_ENTITIES) {
      const hasProjectId = entityManager.connection
        .getMetadata(entity)
        .columns.some((column) => column.propertyName === "projectId")
      if (hasProjectId) {
        await entityManager.softDelete(entity, { projectId })
      }
    }

    await entityManager.softDelete(Project, { id: projectId })
  }

  private toRecord(project: Project): ProjectRecord {
    return {
      id: project.id,
      organizationId: project.organizationId,
      name: project.name,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      conversationRetentionDays: project.conversationRetentionDays,
      conversationStorage: project.conversationStorage,
    }
  }

  async findPickerProjectsByIds(projectIds: string[]): Promise<
    {
      id: string
      name: string
      organizationId: string
      organizationName: string
    }[]
  > {
    if (projectIds.length === 0) return []

    const projects = await this.repo().find({
      where: { id: In(projectIds) },
      relations: { organization: true },
      order: { name: "ASC" },
    })

    return projects.flatMap((project) =>
      project.organization
        ? [
            {
              id: project.id,
              name: project.name,
              organizationId: project.organizationId,
              organizationName: project.organization.name,
            },
          ]
        : [],
    )
  }

  private repo(): Repository<Project> {
    return this.transactionService.getManager().getRepository(Project)
  }
}
