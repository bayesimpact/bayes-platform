import { randomUUID } from "node:crypto"
import {
  AgentModel,
  type AgentType,
  type BackofficeAgentListItemDto,
  BackofficeRoutes,
  DocumentsRagMode,
} from "@bayes-platform/api-contracts"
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
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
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

describe("Backoffice - list agents", () => {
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

  it("returns default pagination metadata when no params are passed", async () => {
    const { agent } = await createAuthorizedContext()
    const response = await request({
      route: BackofficeRoutes.listAgents,
      token: "token",
    })
    expectResponse(response, 200)
    const { agents, total, page, limit } = response.body.data
    expect(page).toBe(0)
    expect(limit).toBe(10)
    expect(total).toBeGreaterThanOrEqual(1)
    expect(agents.some((candidate: { id: string }) => candidate.id === agent.id)).toBe(true)
  })

  it("returns the project name for each agent", async () => {
    const { agent, project } = await createAuthorizedContext()
    const response = await request({
      route: BackofficeRoutes.listAgents,
      token: "token",
    })
    expectResponse(response, 200)
    const returned = response.body.data.agents.find(
      (candidate: { id: string }) => candidate.id === agent.id,
    )
    expect(returned?.projectId).toBe(project.id)
    expect(returned?.projectName).toBe(project.name)
  })

  it("paginates with the requested page and limit", async () => {
    const { project, organization } = await createAuthorizedContext()
    for (let agentIndex = 0; agentIndex < 15; agentIndex++) {
      await repositories.agentRepository.save(
        agentFactory
          .transient({ project, organization })
          .build({ name: `bulk-agent-${agentIndex}-${randomUUID()}` }),
      )
    }
    const firstPage = await request({
      route: BackofficeRoutes.listAgents,
      query: { page: "0", limit: "10" },
      token: "token",
    })
    expectResponse(firstPage, 200)
    expect(firstPage.body.data.agents).toHaveLength(10)

    const secondPage = await request({
      route: BackofficeRoutes.listAgents,
      query: { page: "1", limit: "10" },
      token: "token",
    })
    expectResponse(secondPage, 200)
    expect(secondPage.body.data.agents.length).toBeGreaterThan(0)
    const firstPageIds = new Set(
      firstPage.body.data.agents.map((candidate: { id: string }) => candidate.id),
    )
    for (const candidate of secondPage.body.data.agents) {
      expect(firstPageIds.has(candidate.id)).toBe(false)
    }
  })

  it("filters by agent name", async () => {
    const { project, organization } = await createAuthorizedContext()
    const uniqueName = `findme-agent-${randomUUID()}`
    const matchingAgent = await repositories.agentRepository.save(
      agentFactory.transient({ project, organization }).build({ name: uniqueName }),
    )
    const response = await request({
      route: BackofficeRoutes.listAgents,
      query: { search: "findme-agent" },
      token: "token",
    })
    expectResponse(response, 200)
    expect(
      response.body.data.agents.some(
        (candidate: { id: string }) => candidate.id === matchingAgent.id,
      ),
    ).toBe(true)
  })

  describe("settings and filters", () => {
    type Context = Awaited<ReturnType<typeof createAuthorizedContext>>

    /** An agent of the context's project. Without `settings` it has no revision at all. */
    const addAgent = async (
      { project, organization }: Context,
      {
        name,
        type = "conversation",
        settings,
      }: { name: string; type?: AgentType; settings?: Partial<AgentSettings> },
    ) => {
      const agent = await repositories.agentRepository.save(
        agentFactory.transient({ project, organization }).build({ name, type }),
      )
      if (settings) {
        await repositories.agentSettingsRepository.save(
          agentSettingsFactory.transient({ project, organization, agent }).build(settings),
        )
      }
      return agent
    }

    const listAgents = async (query: Record<string, string> = {}) => {
      const response = await request({
        route: BackofficeRoutes.listAgents,
        query: { limit: "100", ...query },
        token: "token",
      })
      expectResponse(response, 200)
      return response.body.data as typeof BackofficeRoutes.listAgents.response.data
    }

    const namesOf = (agents: BackofficeAgentListItemDto[]) => agents.map((agent) => agent.name)

    it("reads the settings on the revision in production", async () => {
      const context = await createAuthorizedContext()
      const agent = await addAgent(context, {
        name: "published-agent",
        settings: {
          revision: 1,
          isProduction: true,
          model: AgentModel.Gemini35Flash,
          documentsRagMode: DocumentsRagMode.Tags,
        },
      })
      await repositories.agentSettingsRepository.save(
        agentSettingsFactory
          .transient({ ...context, agent })
          .draft()
          .build({ revision: 2, model: AgentModel.Gemma4_26B }),
      )

      const { agents } = await listAgents({ search: "published-agent" })

      expect(agents).toHaveLength(1)
      expect(agents[0]).toMatchObject({
        type: "conversation",
        isPublished: true,
        settings: {
          model: AgentModel.Gemini35Flash,
          customModelId: null,
          customModelName: null,
          documentsRagMode: DocumentsRagMode.Tags,
        },
        mcpServerNames: [],
        embedMode: null,
        isPublicPageEnabled: false,
      })
    })

    it("reads the latest revision of an agent that is not published", async () => {
      const context = await createAuthorizedContext()
      const agent = await addAgent(context, {
        name: "draft-agent",
        settings: { revision: 1, isArchived: true, model: AgentModel.Gemini35Flash },
      })
      await repositories.agentSettingsRepository.save(
        agentSettingsFactory
          .transient({ ...context, agent })
          .draft()
          .build({ revision: 2, model: AgentModel.Gemma4_26B }),
      )
      await addAgent(context, { name: "draft-agent-without-revision" })

      const { agents } = await listAgents({ search: "draft-agent" })

      expect(agents).toHaveLength(2)
      expect(agents[0]).toMatchObject({
        name: "draft-agent",
        isPublished: false,
        settings: { model: AgentModel.Gemma4_26B },
      })
      expect(agents[1]).toMatchObject({
        name: "draft-agent-without-revision",
        isPublished: false,
        settings: null,
      })
    })

    it("filters by publication and by type", async () => {
      const context = await createAuthorizedContext()
      await addAgent(context, { name: "filter-live", settings: { isProduction: true } })
      await addAgent(context, { name: "filter-draft", settings: { isDraft: true } })
      await addAgent(context, {
        name: "filter-extraction",
        type: "extraction",
        settings: { isProduction: true },
      })

      const published = await listAgents({ search: "filter-", publication: "published" })
      expect(namesOf(published.agents)).toEqual(["filter-extraction", "filter-live"])
      expect(published.total).toBe(2)

      const unpublished = await listAgents({ search: "filter-", publication: "unpublished" })
      expect(namesOf(unpublished.agents)).toEqual(["filter-draft"])

      const extraction = await listAgents({ search: "filter-", type: "extraction" })
      expect(namesOf(extraction.agents)).toEqual(["filter-extraction"])
    })

    it("filters by model and counts the agents of each model", async () => {
      const context = await createAuthorizedContext()
      const customModel = await repositories.customModelRepository.save(
        customModelFactory.build({
          projectId: context.project.id,
          name: "Sample workspace model",
          baseModel: AgentModel.Gemma4_26B,
        }),
      )
      await addAgent(context, {
        name: "model-platform",
        settings: { isProduction: true, model: AgentModel.Gemma4_26B },
      })
      await addAgent(context, {
        name: "model-workspace",
        settings: {
          isProduction: true,
          model: AgentModel.Gemma4_26B,
          customModelId: customModel.id,
        },
      })

      const platform = await listAgents({ search: "model-", model: AgentModel.Gemma4_26B })
      expect(namesOf(platform.agents)).toEqual(["model-platform"])

      const workspace = await listAgents({ search: "model-", customModelId: customModel.id })
      expect(namesOf(workspace.agents)).toEqual(["model-workspace"])
      expect(workspace.agents[0]?.settings).toMatchObject({
        customModelId: customModel.id,
        customModelName: "Sample workspace model",
      })

      // The options count every readable agent, whatever the search and the filters. The third
      // one is the agent `createAuthorizedContext` creates.
      expect(workspace.modelOptions).toHaveLength(3)
      expect(workspace.modelOptions).toEqual(
        expect.arrayContaining([
          {
            model: AgentModel.Gemma4_26B,
            customModelId: null,
            customModelName: null,
            agentCount: 1,
          },
          {
            model: AgentModel.Gemma4_26B,
            customModelId: customModel.id,
            customModelName: "Sample workspace model",
            agentCount: 1,
          },
          { model: AgentModel._Mock, customModelId: null, customModelName: null, agentCount: 1 },
        ]),
      )
    })

    it("filters by document search mode", async () => {
      const context = await createAuthorizedContext()
      await addAgent(context, {
        name: "rag-all",
        settings: { isProduction: true, documentsRagMode: DocumentsRagMode.All },
      })
      await addAgent(context, {
        name: "rag-none",
        settings: { isProduction: true, documentsRagMode: DocumentsRagMode.None },
      })

      const { agents } = await listAgents({ search: "rag-", ragMode: DocumentsRagMode.None })

      expect(namesOf(agents)).toEqual(["rag-none"])
    })

    it("lists the enabled MCP servers without the built-in ones, and filters on them", async () => {
      const context = await createAuthorizedContext()
      const withServers = await addAgent(context, { name: "mcp-enabled" })
      const onlyDisabled = await addAgent(context, { name: "mcp-disabled" })
      const onlyBuiltIn = await addAgent(context, { name: "mcp-built-in" })
      const searchServer = await repositories.mcpServerRepository.save(
        mcpServerFactory.build({ name: "Search", projectId: context.project.id }),
      )
      const calendarServer = await repositories.mcpServerRepository.save(
        mcpServerFactory.build({ name: "Calendar", projectId: context.project.id }),
      )
      const builtInServer = await repositories.mcpServerRepository.save(
        mcpServerFactory.preset(PDF_EXPORT_PRESET_SLUG).build({ name: "PDF export" }),
      )
      await repositories.agentMcpServerRepository.save([
        agentMcpServerFactory.transient({ agent: withServers, mcpServer: searchServer }).build(),
        agentMcpServerFactory.transient({ agent: withServers, mcpServer: calendarServer }).build(),
        agentMcpServerFactory.transient({ agent: withServers, mcpServer: builtInServer }).build(),
        agentMcpServerFactory
          .transient({ agent: onlyDisabled, mcpServer: searchServer })
          .build({ enabled: false }),
        agentMcpServerFactory.transient({ agent: onlyBuiltIn, mcpServer: builtInServer }).build(),
      ])

      const withMcp = await listAgents({ search: "mcp-", mcp: "with" })
      expect(namesOf(withMcp.agents)).toEqual(["mcp-enabled"])
      expect(withMcp.agents[0]?.mcpServerNames).toEqual(["Calendar", "Search"])

      const withoutMcp = await listAgents({ search: "mcp-", mcp: "without" })
      expect(namesOf(withoutMcp.agents)).toEqual(["mcp-built-in", "mcp-disabled"])
    })

    it("filters by integration", async () => {
      const context = await createAuthorizedContext()
      const widget = await addAgent(context, { name: "embed-widget" })
      const api = await addAgent(context, { name: "embed-api" })
      const publicPage = await addAgent(context, { name: "embed-page" })
      const off = await addAgent(context, { name: "embed-off" })
      await addAgent(context, { name: "embed-never-set" })
      await repositories.agentEmbedConfigRepository.save([
        agentEmbedConfigFactory.transient({ ...context, agent: widget }).build(),
        agentEmbedConfigFactory
          .transient({ ...context, agent: api })
          .build({ integrationMode: "api" }),
        agentEmbedConfigFactory
          .transient({ ...context, agent: publicPage })
          .build({ isEnabled: false, isPublicPageEnabled: true }),
        agentEmbedConfigFactory.transient({ ...context, agent: off }).build({ isEnabled: false }),
      ])

      const embedded = await listAgents({ search: "embed-", embed: "embed" })
      expect(
        embedded.agents.map((agent) => [agent.name, agent.embedMode, agent.isPublicPageEnabled]),
      ).toEqual([
        ["embed-api", "api", false],
        ["embed-widget", "widget", false],
      ])

      const publicPages = await listAgents({ search: "embed-", embed: "public-page" })
      expect(namesOf(publicPages.agents)).toEqual(["embed-page"])
      expect(publicPages.agents[0]).toMatchObject({ embedMode: null, isPublicPageEnabled: true })

      const none = await listAgents({ search: "embed-", embed: "none" })
      expect(namesOf(none.agents)).toEqual(["embed-never-set", "embed-off"])
    })

    it("combines the filters and ignores a value it does not know", async () => {
      const context = await createAuthorizedContext()
      await addAgent(context, {
        name: "combined-match",
        settings: { isProduction: true, documentsRagMode: DocumentsRagMode.None },
      })
      await addAgent(context, {
        name: "combined-draft",
        settings: { isDraft: true, documentsRagMode: DocumentsRagMode.None },
      })

      const combined = await listAgents({
        search: "combined-",
        publication: "published",
        ragMode: DocumentsRagMode.None,
        mcp: "without",
      })
      expect(namesOf(combined.agents)).toEqual(["combined-match"])

      const unknown = await listAgents({ search: "combined-", publication: "sometimes" })
      expect(namesOf(unknown.agents)).toEqual(["combined-draft", "combined-match"])
    })
  })
})
