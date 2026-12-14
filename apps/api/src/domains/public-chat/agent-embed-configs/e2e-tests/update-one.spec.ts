import { randomUUID } from "node:crypto"
import { AgentEmbedConfigsRoutes } from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../../test/request"
import { AgentEmbedConfig } from "../agent-embed-config.entity"
import { agentEmbedConfigFactory } from "../agent-embed-config.factory"
import { AgentEmbedConfigsManagementModule } from "../agent-embed-configs-management.module"

describe("AgentEmbedConfigs Management - PATCH one", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let agentId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [AgentEmbedConfigsManagementModule],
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
    authSubject = `oidc|${randomUUID()}`
    const { organization, project, agent } = await createOrganizationWithAgent(repositories, {
      user: { authSubject },
      organizationMembership: { roleKeys: ["org_member"] },
      projectMembership: { roleKeys: ["project_owner"] },
      agentMembership: { roleKeys: ["agent_owner"] },
    })
    organizationId = organization.id
    projectId = project.id
    agentId = agent.id

    const agentEntity = await repositories.agentRepository.findOneOrFail({ where: { id: agentId } })
    const organizationEntity = await repositories.organizationRepository.findOneOrFail({
      where: { id: organizationId },
    })
    const projectEntity = await repositories.projectRepository.findOneOrFail({
      where: { id: projectId },
    })
    const config = agentEmbedConfigFactory
      .transient({ organization: organizationEntity, project: projectEntity, agent: agentEntity })
      .build({ isEnabled: false, allowedOrigins: [] })
    await repositories.agentEmbedConfigRepository.save(config)
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  it("returns 200 with success and updates isEnabled", async () => {
    const response = await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { isEnabled: true } },
    })

    expectResponse(response, 200)
    expect(response.body.data.success).toBe(true)

    const updated = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(updated.isEnabled).toBe(true)
  })

  it("updates allowedOrigins", async () => {
    const origins = ["https://app.example.com", "https://staging.example.com"]
    const response = await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { allowedOrigins: origins } },
    })

    expectResponse(response, 200)
    const updated = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(updated.allowedOrigins).toEqual(origins)
  })

  it("stores allowedOrigins as origins, without a trailing slash or a duplicate", async () => {
    const response = await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: {
        payload: { allowedOrigins: ["https://App.Example.com/", "https://app.example.com"] },
      },
    })

    expectResponse(response, 200)
    const updated = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(updated.allowedOrigins).toEqual(["https://app.example.com"])
  })

  it.each([
    "app.example.com",
    "https://app.example.com/chat",
    "https://*.example.com",
  ])("refuses %p as an allowed origin and changes nothing", async (entry) => {
    const response = await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { isEnabled: true, allowedOrigins: ["https://ok.example.com", entry] } },
    })

    expectResponse(response, 400)
    // The answer names the refused entry.
    expect(JSON.stringify(response.body)).toContain(entry)
    const unchanged = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(unchanged.allowedOrigins).toEqual([])
    expect(unchanged.isEnabled).toBe(false)
  })

  it("updates integrationMode and isPublicPageEnabled, widget and off by default", async () => {
    const before = await setup.getRepository(AgentEmbedConfig).findOneOrFail({ where: { agentId } })
    expect(before.integrationMode).toBe("widget")
    expect(before.isPublicPageEnabled).toBe(false)

    const response = await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { integrationMode: "api", isPublicPageEnabled: true } },
    })

    expectResponse(response, 200)
    const updated = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(updated.integrationMode).toBe("api")
    expect(updated.isPublicPageEnabled).toBe(true)

    const read = await request({
      route: AgentEmbedConfigsRoutes.getOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
    })
    expect(read.body.data).toMatchObject({ integrationMode: "api", isPublicPageEnabled: true })
  })

  it("refuses an unknown integrationMode", async () => {
    const response = await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      // biome-ignore lint/suspicious/noExplicitAny: a value the type forbids, sent on purpose
      request: { payload: { integrationMode: "iframe" as any } },
    })

    expectResponse(response, 400)
  })

  it("updates bannerText and clears it with null", async () => {
    const response = await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { bannerText: "Test version, healthcare staff only" } },
    })

    expectResponse(response, 200)
    const updated = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(updated.bannerText).toBe("Test version, healthcare staff only")

    await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { bannerText: null } },
    })
    const cleared = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(cleared.bannerText).toBeNull()
  })

  it("only updates specified fields (partial update)", async () => {
    await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { isEnabled: true } },
    })

    const afterFirst = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    const embedTokenAfterFirst = afterFirst.embedToken

    await request({
      route: AgentEmbedConfigsRoutes.updateOne,
      pathParams: { organizationId, projectId, agentId },
      token: "token",
      request: { payload: { allowedOrigins: ["https://new.example.com"] } },
    })

    const afterSecond = await setup
      .getRepository(AgentEmbedConfig)
      .findOneOrFail({ where: { agentId } })
    expect(afterSecond.isEnabled).toBe(true)
    expect(afterSecond.embedToken).toBe(embedTokenAfterFirst)
    expect(afterSecond.allowedOrigins).toEqual(["https://new.example.com"])
  })
})
