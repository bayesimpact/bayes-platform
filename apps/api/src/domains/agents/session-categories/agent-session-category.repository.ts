import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { AgentSessionCategory } from "./agent-session-category.entity"
import { ProjectAgentSessionCategory } from "./project-agent-session-category.entity"

@Injectable()
export class AgentSessionCategoryRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * Gives `toAgentId` the active conversation categories of `fromAgentId` that the project still
   * has, as an agent created now could get them.
   */
  async copyActiveCategories({
    fromAgentId,
    toAgentId,
  }: {
    fromAgentId: string
    toAgentId: string
  }): Promise<number> {
    const categories = await this.repo().find({
      where: { agentId: fromAgentId },
      relations: { projectAgentSessionCategory: true },
      order: { name: "ASC" },
    })
    const copies = categories
      .filter(
        (category) =>
          category.projectAgentSessionCategory &&
          category.projectAgentSessionCategory.deletedAt === null,
      )
      .map((category) =>
        this.repo().create({
          agentId: toAgentId,
          projectAgentSessionCategoryId: category.projectAgentSessionCategoryId,
          name: category.name,
        }),
      )
    if (copies.length > 0) await this.repo().save(copies)
    return copies.length
  }

  /** Gives a new agent every active conversation category of its project. */
  async giveProjectCategories({
    projectId,
    agentId,
  }: {
    projectId: string
    agentId: string
  }): Promise<number> {
    const projectCategories = await this.transactionService
      .getManager()
      .getRepository(ProjectAgentSessionCategory)
      .find({ where: { projectId }, order: { name: "ASC" } })
    const categories = projectCategories.map((projectCategory) =>
      this.repo().create({
        agentId,
        projectAgentSessionCategoryId: projectCategory.id,
        name: projectCategory.name,
      }),
    )
    if (categories.length > 0) await this.repo().save(categories)
    return categories.length
  }

  /**
   * The active categories of the agent, sorted by name, each with the description of its project
   * category, or null when it has none.
   */
  async findAllWithDescription(
    agentId: string,
  ): Promise<{ name: string; description: string | null }[]> {
    const categories = await this.repo().find({
      where: { agentId },
      relations: { projectAgentSessionCategory: true },
    })
    return categories
      .map((category) => ({
        name: category.name,
        description: category.projectAgentSessionCategory?.description?.trim() || null,
      }))
      .sort((leftCategory, rightCategory) => leftCategory.name.localeCompare(rightCategory.name))
  }

  /**
   * For each given category of an agent, the id of the current revision of its project category.
   * A classification stores it on the session, to keep the name and description it was made with.
   * A category of an agent with no project category, or whose project category has no revision
   * record, is absent from the result.
   */
  async findCurrentRevisionIds(agentSessionCategoryIds: string[]): Promise<Map<string, string>> {
    if (agentSessionCategoryIds.length === 0) return new Map()
    const rows: { agentSessionCategoryId: string; revisionId: string }[] =
      await this.transactionService.getManager().query(
        `SELECT agent_category.id AS "agentSessionCategoryId", category_revision.id AS "revisionId"
         FROM agent_session_category agent_category
         JOIN project_agent_session_category project_category
           ON project_category.id = agent_category.project_agent_session_category_id
         JOIN project_agent_session_category_revision category_revision
           ON category_revision.project_agent_session_category_id = project_category.id
          AND category_revision.revision = project_category.revision
         WHERE agent_category.id = ANY($1::uuid[])`,
        [agentSessionCategoryIds],
      )
    return new Map(rows.map((row) => [row.agentSessionCategoryId, row.revisionId]))
  }

  /** Among the given categories of agents, the ones at least one conversation carries. */
  async findIdsUsedInConversations(agentSessionCategoryIds: string[]): Promise<Set<string>> {
    if (agentSessionCategoryIds.length === 0) return new Set()
    const rows: { id: string }[] = await this.transactionService.getManager().query(
      `SELECT agent_category.id
       FROM agent_session_category agent_category
       WHERE agent_category.id = ANY($1::uuid[])
         AND EXISTS (
           SELECT 1
           FROM conversation_agent_session_category session_category
           WHERE session_category.agent_session_category_id = agent_category.id
         )`,
      [agentSessionCategoryIds],
    )
    return new Set(rows.map((row) => row.id))
  }

  private repo(): Repository<AgentSessionCategory> {
    return this.transactionService.getManager().getRepository(AgentSessionCategory)
  }
}
