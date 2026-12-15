import { randomUUID } from "node:crypto"
import { DocumentsRoutes, MimeTypes } from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { removeNullish } from "@/common/utils/remove-nullish"
import { ActivitiesModule } from "@/domains/activities/activities.module"
import { createOrganizationWithDocument } from "@/domains/organizations/organization.factory"
import { ensureRbacCatalog } from "../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../test/request"
import { DocumentsModule } from "../documents.module"
import { withDocumentAuthAndEmbeddingsMocks } from "../test-overrides"

describe("Documents - presignMany", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let accessToken: string | undefined = "token"
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [DocumentsModule, ActivitiesModule],
      applyOverrides: (moduleBuilder) =>
        withDocumentAuthAndEmbeddingsMocks(moduleBuilder, () => authSubject),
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
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async () => {
    const { user, organization, project } = await createOrganizationWithDocument(repositories, {
      user: { authSubject },
      projectMembership: { roleKeys: ["project_admin"] },
    })
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
  }

  const subject = async (sourceType: string) =>
    request({
      route: DocumentsRoutes.presignMany,
      pathParams: removeNullish({ organizationId, projectId, sourceType }),
      token: accessToken,
      request: {
        payload: { files: [{ fileName: "notes.pdf", mimeType: MimeTypes.pdf, size: 1024 }] },
      },
    })

  it("should refuse to reserve the file of a resource library", async () => {
    await createContext()

    const response = await subject("resourceLibrary")

    expectResponse(response, 422)
    const count = await repositories.documentRepository.count({
      where: { projectId, sourceType: "resourceLibrary" },
    })
    expect(count).toBe(0)
  })
})
