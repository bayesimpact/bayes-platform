import { ResourceLibrariesRoutes } from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { removeNullish } from "@/common/utils/remove-nullish"
import { agentFactory } from "@/domains/agents/agent.factory"
import { createDocumentForProject } from "@/domains/documents/document.factory"
import { ResourceLibraryFilesService } from "@/domains/documents/resource-library-files/resource-library-files.service"
import { createOrganizationWithProject } from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../test/request"
import { ResourceLibrariesModule } from "../resource-libraries.module"
import { ResourceLibrary } from "../resource-library.entity"
import {
  buildResource,
  createResourceFileForProject,
  createResourceLibraryForProject,
} from "../resource-library.factory"

describe("ResourceLibraries - deleteOne", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let resourceLibraryId: string
  let accessToken: string | undefined = "token"
  let authSubject = "oidc|123"

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [ResourceLibrariesModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    repositories = setup.getAllRepositories()
    await ensureRbacCatalog(setup.module)
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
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

  const subject = async () =>
    request({
      route: ResourceLibrariesRoutes.deleteOne,
      pathParams: removeNullish({ organizationId, projectId, resourceLibraryId }),
      token: accessToken,
    })

  it("soft-deletes the library and clears its agent join rows", async () => {
    const { user, organization, project } = await createOrganizationWithProject(repositories)
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!

    const resourceLibrary = await createResourceLibraryForProject({
      repositories,
      organization,
      project,
    })
    resourceLibraryId = resourceLibrary.id

    const agent = agentFactory.transient({ organization, project }).build()
    agent.resourceLibraries = [resourceLibrary]
    await repositories.agentRepository.save(agent)

    expectResponse(await subject(), 200)

    const stored = await setup
      .getRepository(ResourceLibrary)
      .findOne({ where: { id: resourceLibraryId } })
    expect(stored).toBeNull()

    const joinRows = await setup.dataSource.query(
      "SELECT * FROM agent_resource_library WHERE resource_library_id = $1",
      [resourceLibraryId],
    )
    expect(joinRows).toHaveLength(0)
  })

  it("deletes the resources of the library and their files", async () => {
    const { user, organization, project } = await createOrganizationWithProject(repositories)
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
    const file = await createResourceFileForProject({ repositories, organization, project })
    const privateDocument = await createDocumentForProject({ repositories, organization, project })
    const resourceLibrary = await createResourceLibraryForProject({
      repositories,
      organization,
      project,
      params: {
        resourceLibrary: {
          resources: [buildResource(), buildResource({ linkType: "file", document: file })],
        },
      },
    })
    resourceLibraryId = resourceLibrary.id

    expectResponse(await subject(), 200)

    expect(await repositories.resourceLibraryResourceRepository.count()).toBe(0)
    const remaining = await repositories.documentRepository.find()
    expect(remaining.map((document) => document.id)).toEqual([privateDocument.id])
  })

  it("keeps the library, its resources and its files when one step fails", async () => {
    const { user, organization, project } = await createOrganizationWithProject(repositories)
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
    const file = await createResourceFileForProject({ repositories, organization, project })
    const resourceLibrary = await createResourceLibraryForProject({
      repositories,
      organization,
      project,
      params: {
        resourceLibrary: {
          resources: [buildResource(), buildResource({ linkType: "file", document: file })],
        },
      },
    })
    resourceLibraryId = resourceLibrary.id
    // The last write of the deletion fails, after the resources and the library were removed.
    const lastStep = jest
      .spyOn(setup.module.get(ResourceLibraryFilesService), "deleteRow")
      .mockRejectedValueOnce(new Error("database is gone"))

    expectResponse(await subject(), 500)
    lastStep.mockRestore()

    const stored = await setup
      .getRepository(ResourceLibrary)
      .findOne({ where: { id: resourceLibraryId } })
    expect(stored?.resources).toHaveLength(2)
    expect(await repositories.documentRepository.countBy({ id: file.id })).toBe(1)
  })
})
