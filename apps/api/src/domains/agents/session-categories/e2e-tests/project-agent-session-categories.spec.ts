import {
  AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH,
  ProjectAgentSessionCategoriesRoutes,
} from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { removeNullish } from "@/common/utils/remove-nullish"
import { agentFactory } from "@/domains/agents/agent.factory"
import { AgentsModule } from "@/domains/agents/agents.module"
import { createOrganizationWithProject } from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../../test/request"

describe("ProjectAgentSessionCategories", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let accessToken: string | undefined = "token"
  let authSubject = "oidc|123"
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [AgentsModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
    expectActivityCreated = bindExpectActivityCreated(repositories.activityRepository)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    accessToken = "token"
    authSubject = "oidc|123"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async () => {
    const { user, organization, project } = await createOrganizationWithProject(repositories)
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
    return { user, organization, project }
  }

  /** Gives the category to an agent, then to a conversation with that agent. */
  const assignCategoryToConversation = async (
    { user, organization, project }: Awaited<ReturnType<typeof createContext>>,
    categoryId: string,
  ) => {
    const agent = await repositories.agentRepository.save(
      agentFactory.transient({ organization, project }).build(),
    )
    const agentSessionCategory = await repositories.agentSessionCategoryRepository.save(
      repositories.agentSessionCategoryRepository.create({
        agentId: agent.id,
        projectAgentSessionCategoryId: categoryId,
        name: "Support",
      }),
    )
    const session = await repositories.conversationAgentSessionRepository.save(
      repositories.conversationAgentSessionRepository.create({
        organizationId: organization.id,
        projectId: project.id,
        agentId: agent.id,
        userId: user.id,
        type: "playground",
      }),
    )
    await repositories.conversationAgentSessionCategoryRepository.save(
      repositories.conversationAgentSessionCategoryRepository.create({
        conversationAgentSessionId: session.id,
        agentSessionCategoryId: agentSessionCategory.id,
      }),
    )
    return { agentSessionCategoryId: agentSessionCategory.id }
  }

  describe("createOne", () => {
    const subject = async (
      payload?: typeof ProjectAgentSessionCategoriesRoutes.createOne.request,
    ) =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.createOne,
        pathParams: removeNullish({ organizationId, projectId }),
        token: accessToken,
        request: payload,
      })

    it("should create a new category and return it", async () => {
      await createContext()

      const response = await subject({
        payload: { name: "Support", assignToAllConversationalAgents: false },
      })

      expectResponse(response, 201)
      expect(response.body.data.name).toBe("Support")
      expect(response.body.data.id).toBeDefined()

      await expectActivityCreated("project.add_agent_session_category")
    })

    it("should create a category with a description", async () => {
      await createContext()

      const response = await subject({
        payload: {
          name: "Support",
          description: "  The user asks for help with the product.  ",
          assignToAllConversationalAgents: false,
        },
      })

      expectResponse(response, 201)
      expect(response.body.data.description).toBe("The user asks for help with the product.")
      const saved = await repositories.projectAgentSessionCategoryRepository.findOneByOrFail({
        id: response.body.data.id,
      })
      expect(saved.description).toBe("The user asks for help with the product.")
    })

    it("should create a category without a description", async () => {
      await createContext()

      const response = await subject({
        payload: { name: "Support", assignToAllConversationalAgents: false },
      })

      expectResponse(response, 201)
      expect(response.body.data.description).toBeNull()
    })

    it("should refuse a description that is too long", async () => {
      await createContext()

      const response = await subject({
        payload: {
          name: "Support",
          description: "x".repeat(AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH + 1),
          assignToAllConversationalAgents: false,
        },
      })

      expectResponse(response, 400)
    })

    it("should restore a previously soft-deleted category", async () => {
      await createContext()

      const first = await subject({
        payload: { name: "Support", assignToAllConversationalAgents: false },
      })
      const categoryId = first.body.data.id

      await request({
        route: ProjectAgentSessionCategoriesRoutes.deleteOne,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken,
      })

      const restored = await subject({
        payload: { name: "Support", assignToAllConversationalAgents: false },
      })

      expectResponse(restored, 201)
      expect(restored.body.data.id).toBe(categoryId)
      expect(restored.body.data.name).toBe("Support")
    })

    it("should trim whitespace from category name", async () => {
      await createContext()

      const response = await subject({
        payload: { name: "  Support  ", assignToAllConversationalAgents: false },
      })

      expectResponse(response, 201)
      expect(response.body.data.name).toBe("Support")
    })

    it("should return 401 when not authenticated", async () => {
      await createContext()
      accessToken = undefined

      const response = await subject({
        payload: { name: "Support", assignToAllConversationalAgents: false },
      })
      expectResponse(response, 401)
    })
  })

  describe("updateOne", () => {
    const DESCRIPTION = "The user asks for help with the product."

    const createCategory = async (name: string, description?: string) => {
      const created = await request({
        route: ProjectAgentSessionCategoriesRoutes.createOne,
        pathParams: removeNullish({ organizationId, projectId }),
        token: accessToken,
        request: { payload: { name, description, assignToAllConversationalAgents: false } },
      })
      return created.body.data.id as string
    }

    const subject = async (
      categoryId: string,
      payload: { name: string; description: string | null },
    ) =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.updateOne,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken,
        request: { payload },
      })

    const findRevisions = async (categoryId: string) =>
      repositories.projectAgentSessionCategoryRevisionRepository.find({
        where: { projectAgentSessionCategoryId: categoryId },
        order: { revision: "ASC" },
      })

    it("should give a new category its revision 1", async () => {
      await createContext()

      const categoryId = await createCategory("Support", DESCRIPTION)

      expect(await findRevisions(categoryId)).toMatchObject([
        { revision: 1, name: "Support", description: DESCRIPTION },
      ])
    })

    it("should set the description as a new revision", async () => {
      const { user } = await createContext()
      const categoryId = await createCategory("Support")

      const response = await subject(categoryId, { name: "Support", description: DESCRIPTION })

      expectResponse(response, 200)
      expect(response.body.data).toEqual({
        id: categoryId,
        name: "Support",
        description: DESCRIPTION,
        revision: 2,
        isUsedInConversation: false,
      })
      expect(await findRevisions(categoryId)).toMatchObject([
        { revision: 1, name: "Support", description: null, createdByUserId: user.id },
        { revision: 2, name: "Support", description: DESCRIPTION, createdByUserId: user.id },
      ])
      await expectActivityCreated("project.update_agent_session_category")
    })

    it("should clear the description when it is blank", async () => {
      await createContext()
      const categoryId = await createCategory("Support", DESCRIPTION)

      const response = await subject(categoryId, { name: "Support", description: "   " })

      expectResponse(response, 200)
      expect(response.body.data.description).toBeNull()
      expect(response.body.data.revision).toBe(2)
    })

    it("should keep the revision when nothing changes", async () => {
      await createContext()
      const categoryId = await createCategory("Support", DESCRIPTION)

      const response = await subject(categoryId, { name: " Support ", description: DESCRIPTION })

      expectResponse(response, 200)
      expect(response.body.data.revision).toBe(1)
      expect(await findRevisions(categoryId)).toHaveLength(1)
    })

    it("should rename a category that a conversation has, and its copy on the agent", async () => {
      const context = await createContext()
      const categoryId = await createCategory("Support", DESCRIPTION)
      const { agentSessionCategoryId } = await assignCategoryToConversation(context, categoryId)

      const response = await subject(categoryId, { name: "Help", description: DESCRIPTION })

      expectResponse(response, 200)
      expect(response.body.data).toMatchObject({
        name: "Help",
        revision: 2,
        isUsedInConversation: true,
      })
      const agentSessionCategory =
        await repositories.agentSessionCategoryRepository.findOneByOrFail({
          id: agentSessionCategoryId,
        })
      expect(agentSessionCategory.name).toBe("Help")
      expect(await findRevisions(categoryId)).toMatchObject([
        { revision: 1, name: "Support" },
        { revision: 2, name: "Help" },
      ])
    })

    it("should refuse the name of another category of the project", async () => {
      await createContext()
      const categoryId = await createCategory("Support")
      await createCategory("Sales")

      expectResponse(await subject(categoryId, { name: "Sales", description: null }), 409)
    })

    it("should refuse the name of a removed category of the project", async () => {
      await createContext()
      const categoryId = await createCategory("Support")
      const removedCategoryId = await createCategory("Sales")
      await request({
        route: ProjectAgentSessionCategoriesRoutes.deleteOne,
        pathParams: removeNullish({ organizationId, projectId, categoryId: removedCategoryId }),
        token: accessToken,
      })

      expectResponse(await subject(categoryId, { name: "Sales", description: null }), 409)
    })

    it("should refuse an empty name", async () => {
      await createContext()
      const categoryId = await createCategory("Support")

      expectResponse(await subject(categoryId, { name: "  ", description: null }), 400)
    })

    it("should return 404 for a category of another project", async () => {
      await createContext()
      const categoryId = await createCategory("Support")
      await createContext()

      expectResponse(await subject(categoryId, { name: "Support", description: "Else." }), 404)
    })
  })

  describe("getRevisions", () => {
    const createCategory = async (name: string, description?: string) => {
      const created = await request({
        route: ProjectAgentSessionCategoriesRoutes.createOne,
        pathParams: removeNullish({ organizationId, projectId }),
        token: accessToken,
        request: { payload: { name, description, assignToAllConversationalAgents: false } },
      })
      return created.body.data.id as string
    }

    const subject = async (categoryId: string) =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.getRevisions,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken,
      })

    it("should list the revisions with their author, the newest first", async () => {
      const { user } = await createContext()
      const categoryId = await createCategory("Support")
      await request({
        route: ProjectAgentSessionCategoriesRoutes.updateOne,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken,
        request: { payload: { name: "Help", description: "The user asks for help." } },
      })

      const response = await subject(categoryId)

      expectResponse(response, 200)
      expect(response.body.data).toMatchObject([
        { revision: 2, name: "Help", description: "The user asks for help." },
        { revision: 1, name: "Support", description: null },
      ])
      for (const revision of response.body.data) {
        expect(revision.createdByName).toBe(user.name ?? user.email)
        expect(typeof revision.createdAt).toBe("number")
      }
    })

    it("should return 404 for a category of another project", async () => {
      await createContext()
      const categoryId = await createCategory("Support")
      await createContext()

      expectResponse(await subject(categoryId), 404)
    })
  })

  describe("deleteOne", () => {
    const subject = async (categoryId: string) =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.deleteOne,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken,
      })

    it("should soft-delete a category and return success", async () => {
      await createContext()

      const created = await request({
        route: ProjectAgentSessionCategoriesRoutes.createOne,
        pathParams: removeNullish({ organizationId, projectId }),
        token: accessToken,
        request: { payload: { name: "Support", assignToAllConversationalAgents: false } },
      })
      const categoryId = created.body.data.id

      const response = await subject(categoryId)

      expectResponse(response, 200)
      expect(response.body.data.success).toBe(true)

      await expectActivityCreated("project.delete_agent_session_category")
    })

    it("should return 401 when not authenticated", async () => {
      await createContext()
      accessToken = undefined

      const response = await subject("some-id")
      expectResponse(response, 401)
    })
  })
})
