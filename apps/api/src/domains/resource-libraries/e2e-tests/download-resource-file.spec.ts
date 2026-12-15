import { randomUUID } from "node:crypto"
import { ResourceLibrariesRoutes } from "@bayes-platform/api-contracts"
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
import type { Document } from "@/domains/documents/document.entity"
import { createOrganizationWithProject } from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import { ResourceLibrariesModule } from "../resource-libraries.module"
import {
  buildResource,
  createResourceFileForProject,
  createResourceLibraryForProject,
} from "../resource-library.factory"

describe("ResourceLibraries - downloadResourceFile (public)", () => {
  let app: INestApplication<App>
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let authSubject = "oidc|123"

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [ResourceLibrariesModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    repositories = setup.getAllRepositories()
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

  const seedLibraryWithFile = async (document: Partial<Document> = {}) => {
    const { organization, project } = await createOrganizationWithProject(repositories)
    const file = await createResourceFileForProject({
      repositories,
      organization,
      project,
      document,
    })
    const fileResource = buildResource({ linkType: "file", document: file })
    const resourceLibrary = await createResourceLibraryForProject({
      repositories,
      organization,
      project,
      params: { resourceLibrary: { resources: [fileResource] } },
    })
    return { organization, project, resourceLibrary, fileResource, file }
  }

  const download = (ids: {
    organizationId: string
    projectId: string
    resourceLibraryId: string
    resourceId: string
  }) =>
    supertest(app.getHttpServer())
      .get(ResourceLibrariesRoutes.downloadResourceFile.getPath(ids))
      .redirects(0)

  const idsOf = ({
    organization,
    project,
    resourceLibrary,
    fileResource,
  }: Awaited<ReturnType<typeof seedLibraryWithFile>>) => ({
    organizationId: organization.id,
    projectId: project.id,
    resourceLibraryId: resourceLibrary.id,
    resourceId: fileResource.id,
  })

  it("redirects to a signed url for a resource file without auth", async () => {
    const seeded = await seedLibraryWithFile()

    const response = await download(idsOf(seeded))

    expect(response.status).toBe(302)
    expect(response.headers.location).toContain(seeded.file.storageRelativePath)
  })

  // The public link must never serve a file of another kind, whatever a resource row points at.
  it.each([
    "project",
    "extraction",
    "evaluationExtractionRun",
    "agentCsvExtractionRun",
    "app",
  ] as const)("returns 404 when the resource points at a %s document", async (sourceType) => {
    const seeded = await seedLibraryWithFile({ sourceType })

    const response = await download(idsOf(seeded))

    expect(response.status).toBe(404)
  })

  it("returns 404 while the file is not uploaded", async () => {
    const seeded = await seedLibraryWithFile({ uploadStatus: "pending" })
    const response = await download(idsOf(seeded))
    expect(response.status).toBe(404)
  })

  it("returns 404 when the file belongs to another project", async () => {
    const seeded = await seedLibraryWithFile()
    const other = await createOrganizationWithProject(repositories)
    await repositories.documentRepository.update(seeded.file.id, {
      organizationId: other.organization.id,
      projectId: other.project.id,
    })

    const response = await download(idsOf(seeded))

    expect(response.status).toBe(404)
  })

  it("returns 404 when the resource is asked through another library", async () => {
    const seeded = await seedLibraryWithFile()
    const otherLibrary = await createResourceLibraryForProject({
      repositories,
      organization: seeded.organization,
      project: seeded.project,
    })

    const response = await download({ ...idsOf(seeded), resourceLibraryId: otherLibrary.id })

    expect(response.status).toBe(404)
  })

  it("returns 404 for a link resource", async () => {
    const { organization, project } = await createOrganizationWithProject(repositories)
    const resourceLibrary = await createResourceLibraryForProject({
      repositories,
      organization,
      project,
    })

    const response = await download({
      organizationId: organization.id,
      projectId: project.id,
      resourceLibraryId: resourceLibrary.id,
      resourceId: resourceLibrary.resources[0]!.id,
    })

    expect(response.status).toBe(404)
  })

  it("returns 404 for an unknown resource id", async () => {
    const seeded = await seedLibraryWithFile()
    const response = await download({ ...idsOf(seeded), resourceId: randomUUID() })
    expect(response.status).toBe(404)
  })

  it("returns 404 for an id that is not a uuid", async () => {
    const seeded = await seedLibraryWithFile()
    const response = await download({ ...idsOf(seeded), resourceId: "..%2F..%2Fother" })
    expect(response.status).toBe(404)
  })
})
