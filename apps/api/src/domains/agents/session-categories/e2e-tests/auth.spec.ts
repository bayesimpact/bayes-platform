import { randomUUID } from "node:crypto"
import { ProjectAgentSessionCategoriesRoutes } from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { AUTH_ERRORS } from "@/common/errors/auth-errors"
import {
  type AllRepositories,
  clearTestDatabase,
  RandomUuid,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { removeNullish } from "@/common/utils/remove-nullish"
import { AgentsModule } from "@/domains/agents/agents.module"
import { createOrganizationWithProject } from "@/domains/organizations/organization.factory"
import type { ProjectRoleKey } from "@/domains/projects/memberships/project-membership.types"
import { mockForeignAuthSubject, setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../../test/request"

describe("ProjectAgentSessionCategories - Auth", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string | null = RandomUuid.Organization
  let projectId: string | null = RandomUuid.Project
  let categoryId: string | null = randomUUID()
  let accessToken: string | null = "token"
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [AgentsModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    organizationId = RandomUuid.Organization
    projectId = RandomUuid.Project
    categoryId = randomUUID()
    accessToken = "token"
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContextForRole = async (role: ProjectRoleKey = "project_owner") => {
    const { organization, project } = await createOrganizationWithProject(repositories, {
      user: { authSubject },
      projectMembership: { roleKeys: [role] },
    })
    organizationId = organization.id
    projectId = project.id
    accessToken = "token"
    return { organization, project }
  }

  describe("ProjectAgentSessionCategoriesRoutes.createOne", () => {
    const subject = async (
      payload?: typeof ProjectAgentSessionCategoriesRoutes.createOne.request,
    ) =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.createOne,
        pathParams: removeNullish({ organizationId, projectId }),
        token: accessToken ?? undefined,
        request: payload,
      })

    it("requires an authentication token", async () => {
      accessToken = null
      expectResponse(await subject(), 401, AUTH_ERRORS.NO_ACCESS_TOKEN)
    })

    it("requires a valid organization ID", async () => {
      organizationId = ":organizationId"
      expectResponse(await subject(), 400, AUTH_ERRORS.NO_ORGANIZATION_ID)
    })

    it("requires a valid project ID", async () => {
      await createContextForRole("project_owner")
      projectId = randomUUID()
      expectResponse(
        await subject({ payload: { name: "Support", assignToAllConversationalAgents: false } }),
        404,
      )
    })

    it("requires the user to be a member of the organization", async () => {
      await createContextForRole("project_owner")
      authSubject = mockForeignAuthSubject()
      expectResponse(
        await subject({ payload: { name: "Support", assignToAllConversationalAgents: false } }),
        401,
        AUTH_ERRORS.NOT_MEMBER_OF_ORG,
      )
    })

    it("does not allow a simple member to create a category", async () => {
      await createContextForRole("project_member")
      expectResponse(
        await subject({ payload: { name: "Support", assignToAllConversationalAgents: false } }),
        403,
        AUTH_ERRORS.UNAUTHORIZED_RESOURCE,
      )
    })

    it("allows an admin to create a category", async () => {
      await createContextForRole("project_admin")
      expectResponse(
        await subject({ payload: { name: "Support", assignToAllConversationalAgents: false } }),
        201,
      )
    })

    it("allows an owner to create a category", async () => {
      await createContextForRole("project_owner")
      expectResponse(
        await subject({ payload: { name: "Support", assignToAllConversationalAgents: false } }),
        201,
      )
    })
  })

  describe("ProjectAgentSessionCategoriesRoutes.updateOne", () => {
    const subject = async () =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.updateOne,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken ?? undefined,
        request: {
          payload: { name: "Support", description: "The user asks for help with the product." },
        },
      })

    const createCategory = async () => {
      const category = await repositories.projectAgentSessionCategoryRepository.save({
        projectId: projectId!,
        name: "Support",
      })
      categoryId = category.id
    }

    it("requires an authentication token", async () => {
      accessToken = null
      expectResponse(await subject(), 401, AUTH_ERRORS.NO_ACCESS_TOKEN)
    })

    it("requires a valid organization ID", async () => {
      organizationId = ":organizationId"
      expectResponse(await subject(), 400, AUTH_ERRORS.NO_ORGANIZATION_ID)
    })

    it("requires a valid project ID", async () => {
      await createContextForRole("project_owner")
      projectId = randomUUID()
      expectResponse(await subject(), 404)
    })

    it("requires the user to be a member of the organization", async () => {
      await createContextForRole("project_owner")
      authSubject = mockForeignAuthSubject()
      expectResponse(await subject(), 401, AUTH_ERRORS.NOT_MEMBER_OF_ORG)
    })

    it("does not allow a simple member to update a category", async () => {
      await createContextForRole("project_member")
      await createCategory()
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("allows an admin to update a category", async () => {
      await createContextForRole("project_admin")
      await createCategory()
      expectResponse(await subject(), 200)
    })

    it("allows an owner to update a category", async () => {
      await createContextForRole("project_owner")
      await createCategory()
      expectResponse(await subject(), 200)
    })
  })

  describe("ProjectAgentSessionCategoriesRoutes.getRevisions", () => {
    const subject = async () =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.getRevisions,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken ?? undefined,
      })

    const createCategory = async () => {
      const category = await repositories.projectAgentSessionCategoryRepository.save({
        projectId: projectId!,
        name: "Support",
      })
      categoryId = category.id
    }

    it("requires an authentication token", async () => {
      accessToken = null
      expectResponse(await subject(), 401, AUTH_ERRORS.NO_ACCESS_TOKEN)
    })

    it("requires the user to be a member of the organization", async () => {
      await createContextForRole("project_owner")
      authSubject = mockForeignAuthSubject()
      expectResponse(await subject(), 401, AUTH_ERRORS.NOT_MEMBER_OF_ORG)
    })

    it("does not allow a simple member to read the revisions of a category", async () => {
      await createContextForRole("project_member")
      await createCategory()
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("allows an admin to read the revisions of a category", async () => {
      await createContextForRole("project_admin")
      await createCategory()
      expectResponse(await subject(), 200)
    })
  })

  describe("ProjectAgentSessionCategoriesRoutes.deleteOne", () => {
    const subject = async () =>
      request({
        route: ProjectAgentSessionCategoriesRoutes.deleteOne,
        pathParams: removeNullish({ organizationId, projectId, categoryId }),
        token: accessToken ?? undefined,
      })

    it("requires an authentication token", async () => {
      accessToken = null
      expectResponse(await subject(), 401, AUTH_ERRORS.NO_ACCESS_TOKEN)
    })

    it("requires a valid organization ID", async () => {
      organizationId = ":organizationId"
      expectResponse(await subject(), 400, AUTH_ERRORS.NO_ORGANIZATION_ID)
    })

    it("requires a valid project ID", async () => {
      await createContextForRole("project_owner")
      projectId = randomUUID()
      expectResponse(await subject(), 404)
    })

    it("requires the user to be a member of the organization", async () => {
      await createContextForRole("project_owner")
      authSubject = mockForeignAuthSubject()
      expectResponse(await subject(), 401, AUTH_ERRORS.NOT_MEMBER_OF_ORG)
    })

    it("does not allow a simple member to delete a category", async () => {
      await createContextForRole("project_member")
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("allows an owner to delete a category (returns 200 even if category not found)", async () => {
      await createContextForRole("project_owner")
      expectResponse(await subject(), 200)
    })
  })
})
