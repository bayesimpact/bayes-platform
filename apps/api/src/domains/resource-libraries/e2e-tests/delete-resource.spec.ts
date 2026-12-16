import { randomUUID } from "node:crypto"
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

describe("ResourceLibraries - deleteResource", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let resourceLibraryId: string
  let resourceId: string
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

  const createContext = async (
    resources = [buildResource({ title: "Keep me" }), buildResource()],
  ) => {
    const { user, organization, project } = await createOrganizationWithProject(repositories)
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
    resourceId = resources[1]?.id ?? randomUUID()
    const resourceLibrary = await createResourceLibraryForProject({
      repositories,
      organization,
      project,
      params: { resourceLibrary: { resources } },
    })
    resourceLibraryId = resourceLibrary.id
    return { organization, project }
  }

  const subject = async () =>
    request({
      route: ResourceLibrariesRoutes.deleteResource,
      pathParams: removeNullish({ organizationId, projectId, resourceLibraryId, resourceId }),
      token: accessToken,
    })

  it("removes only the targeted resource", async () => {
    await createContext()

    expectResponse(await subject(), 200)

    const stored = await setup
      .getRepository(ResourceLibrary)
      .findOne({ where: { id: resourceLibraryId } })
    expect(stored?.resources).toHaveLength(1)
    expect(stored?.resources[0]?.title).toBe("Keep me")
    expect(stored?.resources.some((resource) => resource.id === resourceId)).toBe(false)
  })

  it("deletes the file of the resource once no resource points at it", async () => {
    const { organization, project } = await createOrganizationWithProject(repositories)
    const file = await createResourceFileForProject({ repositories, organization, project })
    const otherFile = await createResourceFileForProject({ repositories, organization, project })
    const shared = await createResourceFileForProject({ repositories, organization, project })
    const resources = [
      buildResource({ linkType: "file", document: otherFile }),
      buildResource({ linkType: "file", document: file }),
      buildResource({ linkType: "file", document: shared }),
      buildResource({ linkType: "file", document: shared }),
    ]
    const resourceLibrary = await createResourceLibraryForProject({
      repositories,
      organization,
      project,
      params: { resourceLibrary: { resources } },
    })
    const user = await repositories.userRepository.findOneByOrFail({})
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
    resourceLibraryId = resourceLibrary.id
    const remainingFileIds = async () =>
      (await repositories.documentRepository.find()).map((document) => document.id).sort()

    resourceId = resources[1]!.id
    expectResponse(await subject(), 200)
    expect(await remainingFileIds()).toEqual([otherFile.id, shared.id].sort())

    // A file two resources share stays until the last one goes.
    resourceId = resources[2]!.id
    expectResponse(await subject(), 200)
    expect(await remainingFileIds()).toEqual([otherFile.id, shared.id].sort())

    resourceId = resources[3]!.id
    expectResponse(await subject(), 200)
    expect(await remainingFileIds()).toEqual([otherFile.id])
  })

  it("returns 404 when the resource does not exist in the library", async () => {
    await createContext()
    resourceId = randomUUID()

    expectResponse(await subject(), 404)
  })
})
