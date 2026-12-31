import { afterAll } from "@jest/globals"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { AgentsModule } from "../agents.module"
import { AgentSessionCategoriesService } from "./agent-session-categories.service"
import { ProjectAgentSessionCategory } from "./project-agent-session-category.entity"

describe("AgentSessionCategoriesService", () => {
  let service: AgentSessionCategoriesService
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [AgentsModule],
    })
    service = setup.module.get<AgentSessionCategoriesService>(AgentSessionCategoriesService)
    repositories = setup.getAllRepositories()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  describe("replaceActiveCategoriesForAgent", () => {
    it("should create categories and list them", async () => {
      const { agent, project } = await createOrganizationWithAgent(repositories)
      const alphaCategory = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save({ projectId: project.id, name: "alpha" })
      const betaCategory = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save({ projectId: project.id, name: "beta" })

      const result = await service.replaceActiveCategoriesForAgent(agent.id, [
        alphaCategory,
        betaCategory,
      ])

      expect(result.createdCount).toBe(2)
      expect(result.restoredCount).toBe(0)
      expect(result.deletedCount).toBe(0)

      const names = await service.listActiveCategoryNamesForAgent(agent.id)
      expect(names).toEqual(["alpha", "beta"])
    })

    it("should soft-delete categories not in the replacement set", async () => {
      const { agent, project } = await createOrganizationWithAgent(repositories)
      const keepCategory = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save({ projectId: project.id, name: "keep" })
      const removeMeCategory = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save({ projectId: project.id, name: "remove-me" })

      await service.replaceActiveCategoriesForAgent(agent.id, [keepCategory, removeMeCategory])
      const result = await service.replaceActiveCategoriesForAgent(agent.id, [keepCategory])

      expect(result.deletedCount).toBe(1)
      const names = await service.listActiveCategoryNamesForAgent(agent.id)
      expect(names).toEqual(["keep"])
    })

    it("should restore a soft-deleted category when it is included again", async () => {
      const { agent, project } = await createOrganizationWithAgent(repositories)
      const restoredCategory = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save({ projectId: project.id, name: "restored" })
      const goneCategory = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save({ projectId: project.id, name: "gone" })

      await service.replaceActiveCategoriesForAgent(agent.id, [restoredCategory, goneCategory])
      await service.replaceActiveCategoriesForAgent(agent.id, [goneCategory])
      const result = await service.replaceActiveCategoriesForAgent(agent.id, [
        restoredCategory,
        goneCategory,
      ])

      expect(result.restoredCount).toBe(1)
      const names = await service.listActiveCategoryNamesForAgent(agent.id)
      expect(names).toEqual(["gone", "restored"])
    })

    it("should refuse to remove a category a conversation carries, and remove an unused one", async () => {
      const { agent, project, conversationAgentSession } = await createOrganizationWithAgent(
        repositories,
        { withLiveConversationAgentSession: true },
      )
      const [usedCategory, unusedCategory] = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save([
          { projectId: project.id, name: "used" },
          { projectId: project.id, name: "unused" },
        ])
      await service.replaceActiveCategoriesForAgent(agent.id, [usedCategory!, unusedCategory!])
      const usedAgentCategory = await repositories.agentSessionCategoryRepository.findOneByOrFail({
        agentId: agent.id,
        name: "used",
      })
      await repositories.conversationAgentSessionCategoryRepository.save({
        conversationAgentSessionId: conversationAgentSession!.id,
        agentSessionCategoryId: usedAgentCategory.id,
      })

      await expect(
        service.replaceActiveCategoriesForAgent(agent.id, [unusedCategory!]),
      ).rejects.toThrow('Category "used" cannot be removed')
      const result = await service.replaceActiveCategoriesForAgent(agent.id, [usedCategory!])

      expect(result.deletedCount).toBe(1)
      expect(await service.listActiveCategoryNamesForAgent(agent.id)).toEqual(["used"])
    })
  })

  describe("listActiveCategoriesForAgent", () => {
    it("should not load the conversations of the categories", async () => {
      const { agent, project } = await createOrganizationWithAgent(repositories)
      const category = await setup
        .getRepository(ProjectAgentSessionCategory)
        .save({ projectId: project.id, name: "support" })
      await service.replaceActiveCategoriesForAgent(agent.id, [category])

      const [listedCategory] = await service.listActiveCategoriesForAgent(agent.id)

      expect(listedCategory?.name).toBe("support")
      expect(listedCategory?.conversationSessionCategories).toBeUndefined()
    })
  })
})
