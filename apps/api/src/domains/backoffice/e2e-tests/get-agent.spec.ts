import { randomUUID } from "node:crypto"
import { AgentModel, BackofficeRoutes, DocumentsRagMode } from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentFactory } from "@/domains/agents/agent.factory"
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import { DocumentTag } from "@/domains/documents/tags/document-tag.entity"
import { documentTagFactory } from "@/domains/documents/tags/document-tag.factory"
import { agentMcpServerFactory } from "@/domains/mcp-servers/agent-mcp-server.factory"
import { PDF_EXPORT_PRESET_SLUG } from "@/domains/mcp-servers/built-in/built-in-mcp-servers"
import { mcpServerFactory } from "@/domains/mcp-servers/mcp-server.factory"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { agentEmbedConfigFactory } from "@/domains/public-chat/agent-embed-configs/agent-embed-config.factory"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { customModelFactory } from "@/external/llm/workspace-models/custom-model.factory"
import { mockOidcEmailForSub, setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import {
  assignPlatformSuperadminToUser,
  ensureRbacCatalog,
} from "../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../test/request"
import { BackofficeModule } from "../backoffice.module"

describe("Backoffice - get agent", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [BackofficeModule, RbacModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createAuthorizedContext = async () => {
    const email = mockOidcEmailForSub(authSubject)
    const context = await createOrganizationWithAgent(repositories, {
      user: { authSubject, email },
    })
    await assignPlatformSuperadminToUser({ repositories, user: context.user })
    return context
  }

  it("returns agent detail with project, organization and members", async () => {
    const { agent, project, organization, user } = await createAuthorizedContext()
    const response = await request({
      route: BackofficeRoutes.getAgent,
      pathParams: { agentId: agent.id },
      token: "token",
    })
    expectResponse(response, 200)
    const returned = response.body.data
    expect(returned.id).toBe(agent.id)
    expect(returned.name).toBe(agent.name)
    expect(returned.projectId).toBe(project.id)
    expect(returned.projectName).toBe(project.name)
    expect(returned.organizationId).toBe(organization.id)
    expect(returned.organizationName).toBe(organization.name)
    expect(returned.members).toEqual([
      {
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        roles: [expect.objectContaining({ key: "agent_owner", scopeType: "agent" })],
      },
    ])
  })

  it("returns how the agent is set up", async () => {
    const context = await createAuthorizedContext()
    const { agent, agentSettings, project, organization } = context
    await repositories.agentSettingsRepository.update(agentSettings.id, {
      model: AgentModel.Gemini35Flash,
      documentsRagMode: DocumentsRagMode.Tags,
    })
    const tags = await setup.dataSource
      .getRepository(DocumentTag)
      .save([
        documentTagFactory.transient({ project, organization }).build({ name: "Pricing" }),
        documentTagFactory.transient({ project, organization }).build({ name: "Support" }),
      ])
    await repositories.agentRepository.save({ ...agent, documentTags: tags })
    const searchServer = await repositories.mcpServerRepository.save(
      mcpServerFactory.build({ name: "Search", projectId: project.id }),
    )
    const calendarServer = await repositories.mcpServerRepository.save(
      mcpServerFactory.build({ name: "Calendar", projectId: project.id }),
    )
    const builtInServer = await repositories.mcpServerRepository.save(
      mcpServerFactory.preset(PDF_EXPORT_PRESET_SLUG).build({ name: "PDF export" }),
    )
    await repositories.agentMcpServerRepository.save([
      agentMcpServerFactory.transient({ agent, mcpServer: searchServer }).build(),
      agentMcpServerFactory
        .transient({ agent, mcpServer: calendarServer })
        .build({ enabled: false }),
      agentMcpServerFactory.transient({ agent, mcpServer: builtInServer }).build(),
    ])
    await repositories.agentEmbedConfigRepository.save(
      agentEmbedConfigFactory
        .transient({ ...context, agent })
        .build({ integrationMode: "api", isPublicPageEnabled: true }),
    )

    const response = await request({
      route: BackofficeRoutes.getAgent,
      pathParams: { agentId: agent.id },
      token: "token",
    })

    expectResponse(response, 200)
    expect(response.body.data.configuration).toEqual({
      type: "conversation",
      isPublished: true,
      settings: {
        model: AgentModel.Gemini35Flash,
        customModelId: null,
        customModelName: null,
        documentsRagMode: DocumentsRagMode.Tags,
        documentTagNames: ["Pricing", "Support"],
      },
      mcpServerNames: ["Search"],
      integrationMode: "api",
      isPublicPageEnabled: true,
    })
  })

  it("reads the latest revision and its workspace model when none is in production", async () => {
    const context = await createAuthorizedContext()
    const { agent, agentSettings, project } = context
    const customModel = await repositories.customModelRepository.save(
      customModelFactory.build({
        projectId: project.id,
        name: "Sample workspace model",
        baseModel: AgentModel.Gemma4_26B,
      }),
    )
    await repositories.agentSettingsRepository.update(agentSettings.id, {
      isProduction: false,
      model: AgentModel.Gemini35Flash,
    })
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .transient({ ...context, agent })
        .draft()
        .build({
          revision: agentSettings.revision + 1,
          model: AgentModel.Gemma4_26B,
          customModelId: customModel.id,
          documentsRagMode: DocumentsRagMode.None,
        }),
    )

    const response = await request({
      route: BackofficeRoutes.getAgent,
      pathParams: { agentId: agent.id },
      token: "token",
    })

    expectResponse(response, 200)
    expect(response.body.data.configuration).toMatchObject({
      isPublished: false,
      settings: {
        model: AgentModel.Gemma4_26B,
        customModelId: customModel.id,
        customModelName: "Sample workspace model",
        documentsRagMode: DocumentsRagMode.None,
        documentTagNames: [],
      },
    })
  })

  it("returns an empty set-up for an agent without revision, server or integration", async () => {
    const context = await createAuthorizedContext()
    const bareAgent = await repositories.agentRepository.save(
      agentFactory.transient(context).build({ name: "bare-agent" }),
    )

    const response = await request({
      route: BackofficeRoutes.getAgent,
      pathParams: { agentId: bareAgent.id },
      token: "token",
    })

    expectResponse(response, 200)
    expect(response.body.data.configuration).toEqual({
      type: "conversation",
      isPublished: false,
      settings: null,
      mcpServerNames: [],
      integrationMode: null,
      isPublicPageEnabled: false,
    })
  })

  it("returns empty members when no one has access to the agent", async () => {
    await createAuthorizedContext()
    const bareOrg = await repositories.organizationRepository.save(
      repositories.organizationRepository.create({ name: `bare-org-${randomUUID()}` }),
    )
    const bareProject = await repositories.projectRepository.save(
      repositories.projectRepository.create({
        organizationId: bareOrg.id,
        name: `bare-project-${randomUUID()}`,
      }),
    )
    const bareAgent = await repositories.agentRepository.save(
      agentFactory
        .transient({ project: bareProject, organization: bareOrg })
        .build({ name: `bare-agent-${randomUUID()}` }),
    )
    const response = await request({
      route: BackofficeRoutes.getAgent,
      pathParams: { agentId: bareAgent.id },
      token: "token",
    })
    expectResponse(response, 200)
    expect(response.body.data.members).toEqual([])
  })

  it("returns 404 for an unknown agent id", async () => {
    await createAuthorizedContext()
    const response = await request({
      route: BackofficeRoutes.getAgent,
      pathParams: { agentId: randomUUID() },
      token: "token",
    })
    expectResponse(response, 404)
  })
})
