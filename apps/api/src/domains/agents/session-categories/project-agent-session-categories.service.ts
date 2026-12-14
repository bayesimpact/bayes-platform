import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Repository } from "typeorm"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { Agent } from "@/domains/agents/agent.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSessionCategoriesService } from "./agent-session-categories.service"
import { ProjectAgentSessionCategory } from "./project-agent-session-category.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectAgentSessionCategoryRepository } from "./project-agent-session-category.repository"

/** A project category, with whether a conversation already carries it. */
export type ProjectAgentSessionCategoryWithUsage = {
  id: string
  name: string
  description: string | null
  revision: number
  isUsedInConversation: boolean
}

/** One revision of a project category, with the name of its author. */
export type ProjectAgentSessionCategoryRevisionWithAuthor = {
  id: string
  revision: number
  name: string
  description: string | null
  createdAt: Date
  createdByName: string | null
}

@Injectable()
export class ProjectAgentSessionCategoriesService {
  constructor(
    @InjectRepository(ProjectAgentSessionCategory)
    private readonly projectAgentSessionCategoryRepository: Repository<ProjectAgentSessionCategory>,
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<Agent>,
    private readonly agentSessionCategoriesService: AgentSessionCategoriesService,
    private readonly projectAgentSessionCategoryCustomRepository: ProjectAgentSessionCategoryRepository,
    private readonly transactionService: TransactionService,
  ) {}

  async addProjectAgentSessionCategory(
    projectId: string,
    name: string,
    assignToAllConversationalAgents: boolean,
    description?: string | null,
    /** Who adds the category, kept on the revision this makes. */
    userId: string | null = null,
  ): Promise<ProjectAgentSessionCategoryWithUsage> {
    const normalizedName = name.trim()

    const existing = await this.projectAgentSessionCategoryRepository.findOne({
      where: { projectId, name: normalizedName },
      withDeleted: true,
    })

    let category: ProjectAgentSessionCategory
    let isUsedInConversation = false
    if (existing) {
      if (existing.deletedAt !== null) {
        await this.projectAgentSessionCategoryRepository.recover(existing)
      }
      isUsedInConversation =
        await this.projectAgentSessionCategoryCustomRepository.isUsedInConversation(existing.id)
      // A category added again keeps its description, unless a new one comes with it: that is a
      // new revision of the category.
      category =
        description && description !== existing.description
          ? await this.transactionService.run(() =>
              this.projectAgentSessionCategoryCustomRepository.saveNewRevision(existing, {
                name: existing.name,
                description,
                userId,
              }),
            )
          : existing
    } else {
      category = await this.transactionService.run(() =>
        this.projectAgentSessionCategoryCustomRepository.createWithFirstRevision({
          projectId,
          name: normalizedName,
          description: description ?? null,
          userId,
        }),
      )
    }

    if (assignToAllConversationalAgents) {
      const conversationalAgents = await this.agentRepository.find({
        where: { projectId, type: "conversation" },
        select: { id: true },
      })
      for (const agent of conversationalAgents) {
        await this.agentSessionCategoriesService.addCategoryToAgent(agent.id, category)
      }
    }

    return toCategoryWithUsage(category, isUsedInConversation)
  }

  /**
   * Changes the name and the description of a category. A change makes a new revision of the
   * category: the conversations already classified keep the number of the revision they were
   * classified with, and the next classifications read the new name and description.
   */
  async updateProjectAgentSessionCategory(
    projectId: string,
    categoryId: string,
    {
      name,
      description,
      userId,
    }: { name: string; description: string | null; userId: string | null },
  ): Promise<ProjectAgentSessionCategoryWithUsage> {
    return this.transactionService.run(async () => {
      const category = await this.projectAgentSessionCategoryCustomRepository.findOneInProject({
        projectId,
        categoryId,
      })
      if (!category) throw new NotFoundException("Conversation category not found")

      const isUsedInConversation =
        await this.projectAgentSessionCategoryCustomRepository.isUsedInConversation(category.id)
      if (name === category.name && description === category.description) {
        return toCategoryWithUsage(category, isUsedInConversation)
      }

      if (name !== category.name) await this.assertNameIsFree({ projectId, category, name })
      const updated = await this.projectAgentSessionCategoryCustomRepository.saveNewRevision(
        category,
        { name, description, userId },
      )
      return toCategoryWithUsage(updated, isUsedInConversation)
    })
  }

  /** The revisions of a category of the project, the newest first. */
  async listProjectAgentSessionCategoryRevisions(
    projectId: string,
    categoryId: string,
  ): Promise<ProjectAgentSessionCategoryRevisionWithAuthor[]> {
    const category = await this.projectAgentSessionCategoryCustomRepository.findOneInProject({
      projectId,
      categoryId,
    })
    if (!category) throw new NotFoundException("Conversation category not found")

    const revisions = await this.projectAgentSessionCategoryCustomRepository.findRevisions(
      category.id,
    )
    return revisions.map((revision) => ({
      id: revision.id,
      revision: revision.revision,
      name: revision.name,
      description: revision.description,
      createdAt: revision.createdAt,
      createdByName: revision.createdByUser?.name ?? revision.createdByUser?.email ?? null,
    }))
  }

  /** A name stays taken by a removed category: adding that name again restores the category. */
  private async assertNameIsFree({
    projectId,
    category,
    name,
  }: {
    projectId: string
    category: ProjectAgentSessionCategory
    name: string
  }): Promise<void> {
    const sameName = await this.projectAgentSessionCategoryCustomRepository.findByNameInProject({
      projectId,
      name,
    })
    if (sameName && sameName.id !== category.id) {
      throw new ConflictException(
        sameName.deletedAt === null
          ? `A conversation category named "${name}" already exists.`
          : `A removed conversation category is named "${name}". Add it again instead of reusing its name.`,
      )
    }
    const hasAgentNameConflict =
      await this.projectAgentSessionCategoryCustomRepository.hasAgentNameConflict({
        categoryId: category.id,
        name,
      })
    if (hasAgentNameConflict) {
      throw new ConflictException(`An agent already has another category named "${name}".`)
    }
  }

  async deleteProjectAgentSessionCategory(projectId: string, categoryId: string): Promise<void> {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(categoryId)) return

    const category = await this.projectAgentSessionCategoryRepository.findOne({
      where: { id: categoryId, projectId },
      relations: {
        conversationSessionCategories: true,
        agentSessionCategories: { conversationSessionCategories: true },
      },
    })

    if (!category) return

    const isUsedInConversation =
      category.conversationSessionCategories.length > 0 ||
      category.agentSessionCategories.some(
        (agentSessionCategory) => agentSessionCategory.conversationSessionCategories.length > 0,
      )

    if (isUsedInConversation) {
      throw new BadRequestException(
        `Category "${category.name}" cannot be removed because it is already assigned to a conversation.`,
      )
    }

    await this.projectAgentSessionCategoryRepository.softDelete(categoryId)
  }
}

function toCategoryWithUsage(
  category: ProjectAgentSessionCategory,
  isUsedInConversation: boolean,
): ProjectAgentSessionCategoryWithUsage {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    revision: category.revision,
    isUsedInConversation,
  }
}
