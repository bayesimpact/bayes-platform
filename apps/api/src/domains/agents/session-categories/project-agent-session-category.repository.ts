import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { AgentSessionCategory } from "./agent-session-category.entity"
import { ProjectAgentSessionCategory } from "./project-agent-session-category.entity"
import { ProjectAgentSessionCategoryRevision } from "./project-agent-session-category-revision.entity"
import { findProjectAgentSessionCategoryIdsInUse } from "./project-agent-session-category-usage"

@Injectable()
export class ProjectAgentSessionCategoryRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** An active category of the project. Null when the project has no such category. */
  async findOneInProject({
    projectId,
    categoryId,
  }: {
    projectId: string
    categoryId: string
  }): Promise<ProjectAgentSessionCategory | null> {
    return this.repo().findOne({ where: { id: categoryId, projectId } })
  }

  /** The category of the project with that name, removed ones included: a name stays taken. */
  async findByNameInProject({
    projectId,
    name,
  }: {
    projectId: string
    name: string
  }): Promise<ProjectAgentSessionCategory | null> {
    return this.repo().findOne({ where: { projectId, name }, withDeleted: true })
  }

  /** The revisions of the category with their authors, the newest first. */
  async findRevisions(categoryId: string): Promise<ProjectAgentSessionCategoryRevision[]> {
    return this.transactionService
      .getManager()
      .getRepository(ProjectAgentSessionCategoryRevision)
      .find({
        where: { projectAgentSessionCategoryId: categoryId },
        relations: { createdByUser: true },
        order: { revision: "DESC" },
      })
  }

  /** True when a conversation carries the category. */
  async isUsedInConversation(categoryId: string): Promise<boolean> {
    const idsInUse = await findProjectAgentSessionCategoryIdsInUse(
      this.transactionService.getManager(),
      [categoryId],
    )
    return idsInUse.has(categoryId)
  }

  /**
   * True when a conversation carries the category, directly or through an agent that still has it.
   * Unlike `isUsedInConversation`, it leaves out the public chat sessions and the agents that
   * removed the category: this is what forbids its removal from the project.
   */
  async isRemovalBlockedByConversation(categoryId: string): Promise<boolean> {
    const [row]: { isBlocked: boolean }[] = await this.transactionService.getManager().query(
      `SELECT EXISTS (
         SELECT 1
         FROM conversation_agent_session_category session_category
         WHERE session_category.project_agent_session_category_id = $1
       ) OR EXISTS (
         SELECT 1
         FROM agent_session_category agent_category
         JOIN conversation_agent_session_category session_category
           ON session_category.agent_session_category_id = agent_category.id
         WHERE agent_category.project_agent_session_category_id = $1
           AND agent_category.deleted_at IS NULL
       ) AS "isBlocked"`,
      [categoryId],
    )
    return row?.isBlocked ?? false
  }

  /**
   * True when an agent that has the category also has another category with that name, removed
   * ones included: the agent could not take the new name.
   */
  async hasAgentNameConflict({
    categoryId,
    name,
  }: {
    categoryId: string
    name: string
  }): Promise<boolean> {
    const rows: unknown[] = await this.transactionService.getManager().query(
      `SELECT 1
       FROM agent_session_category other_category
       JOIN agent_session_category renamed_category
         ON renamed_category.agent_id = other_category.agent_id
       WHERE renamed_category.project_agent_session_category_id = $1
         AND other_category.id <> renamed_category.id
         AND other_category.name = $2
       LIMIT 1`,
      [categoryId, name],
    )
    return rows.length > 0
  }

  /** Creates a category with its revision 1. Call it inside a transaction. */
  async createWithFirstRevision({
    projectId,
    name,
    description,
    userId,
  }: {
    projectId: string
    name: string
    description: string | null
    userId: string | null
  }): Promise<ProjectAgentSessionCategory> {
    const category = await this.repo().save(
      this.repo().create({ projectId, name, description, revision: 1 }),
    )
    await this.saveRevision(category, userId)
    return category
  }

  /**
   * Gives the category a new name and description as its next revision, and gives the new name to
   * the agents that have the category. Call it inside a transaction.
   */
  async saveNewRevision(
    category: ProjectAgentSessionCategory,
    {
      name,
      description,
      userId,
    }: { name: string; description: string | null; userId: string | null },
  ): Promise<ProjectAgentSessionCategory> {
    const isRenamed = name !== category.name
    category.name = name
    category.description = description
    category.revision += 1
    const saved = await this.repo().save(category)
    await this.saveRevision(saved, userId)
    if (isRenamed) {
      // A query builder, so that the categories an agent removed take the name too.
      await this.transactionService
        .getManager()
        .createQueryBuilder()
        .update(AgentSessionCategory)
        .set({ name })
        .where("project_agent_session_category_id = :categoryId", { categoryId: category.id })
        .execute()
    }
    return saved
  }

  private async saveRevision(
    category: ProjectAgentSessionCategory,
    userId: string | null,
  ): Promise<void> {
    const revisionRepository = this.transactionService
      .getManager()
      .getRepository(ProjectAgentSessionCategoryRevision)
    await revisionRepository.save(
      revisionRepository.create({
        projectAgentSessionCategoryId: category.id,
        revision: category.revision,
        createdByUserId: userId,
        name: category.name,
        description: category.description,
      }),
    )
  }

  private repo(): Repository<ProjectAgentSessionCategory> {
    return this.transactionService.getManager().getRepository(ProjectAgentSessionCategory)
  }
}
