import { RESOURCE_FILE_MAX_SIZE, ResourceLibrariesRoutes } from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import type { INestApplication } from "@nestjs/common"
import supertest from "supertest"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithProject } from "@/domains/organizations/organization.factory"
import type { ProjectRoleKey } from "@/domains/projects/memberships/project-membership.types"
import { setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../test/rbac-test.helpers"
import { ResourceLibrariesModule } from "../resource-libraries.module"

describe("ResourceLibraries - presignResourceFile", () => {
  let app: INestApplication<App>
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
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
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    authSubject = "oidc|123"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async (role: ProjectRoleKey = "project_owner") => {
    const { user, organization, project } = await createOrganizationWithProject(repositories, {
      projectMembership: { roleKeys: [role] },
    })
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
    return { organization, project }
  }

  const presign = (payload: Record<string, unknown> = {}) =>
    supertest(app.getHttpServer())
      .post(ResourceLibrariesRoutes.presignResourceFile.getPath({ organizationId, projectId }))
      .set("Authorization", "Bearer token")
      .send({
        payload: { fileName: "handbook.pdf", mimeType: "application/pdf", size: 1024, ...payload },
      })

  it("reserves a pending resource file and returns its id with an upload URL, not its path", async () => {
    await createContext()

    const response = await presign()

    expect(response.status).toBe(201)
    expect(Object.keys(response.body.data).sort()).toEqual(["fileId", "uploadUrl"])
    const document = await repositories.documentRepository.findOneByOrFail({
      id: response.body.data.fileId,
    })
    expect(document).toMatchObject({
      organizationId,
      projectId,
      sourceType: "resourceLibrary",
      uploadStatus: "pending",
      fileName: "handbook.pdf",
      storageRelativePath: `${organizationId}/${projectId}/${document.id}.pdf`,
    })
  })

  it("refuses a file over the size limit", async () => {
    await createContext()
    const response = await presign({ size: RESOURCE_FILE_MAX_SIZE + 1 })
    expect(response.status).toBe(400)
  })

  it("refuses a file type that is not allowed", async () => {
    await createContext()
    const response = await presign({ fileName: "run.exe", mimeType: "application/x-msdownload" })
    expect(response.status).toBe(422)
  })

  it("forbids a simple member from reserving a file", async () => {
    await createContext("project_member")
    const response = await presign()
    expect(response.status).toBe(403)
  })
})
