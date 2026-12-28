import { AgentModel, type OAuthGrantablePermission } from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { configureGlobalPrefix } from "@/config/api-prefix"
import { Agent } from "@/domains/agents/agent.entity"
import { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
import { obtainTokens, resetRateLimits } from "@/domains/oauth/e2e-tests/oauth-test.helpers"
import type { OrganizationRoleKey } from "@/domains/organizations/memberships/organization-membership.types"
import {
  createOrganizationWithAgent,
  createOrganizationWithProject,
} from "@/domains/organizations/organization.factory"
import { addUserToProject } from "@/domains/projects/memberships/project-membership.factory"
import type { ProjectRoleKey } from "@/domains/projects/memberships/project-membership.types"
import {
  buildResource,
  createResourceFileForProject,
  createResourceLibraryForProject,
} from "@/domains/resource-libraries/resource-library.factory"
import { listenOnLoopback, setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../test/rbac-test.helpers"
import {
  AGENT_NOT_DUPLICABLE_ERROR,
  AGENT_NOT_FOUND_ERROR,
  NO_DRAFT_TO_SAVE_ERROR,
  PROJECT_NOT_FOUND_ERROR,
} from "../mcp-agent-tools.service"
import { McpEndpointModule } from "../mcp-endpoint.module"
import {
  RESOURCE_LIBRARY_NOT_FOUND_ERROR,
  RESOURCE_LIBRARY_PROJECT_NOT_FOUND_ERROR,
  RESOURCE_NOT_FOUND_ERROR,
} from "../mcp-resource-library-tools.service"

type ProtocolEra = "2026-07-28" | "2025"

const ALL_PERMISSIONS: OAuthGrantablePermission[] = [
  "project.read",
  "agent.create",
  "agent.settings.draft.update",
  "evaluation.conversation.dataset.update",
  "evaluation.conversation.run.create",
  "resource_library.read",
  "resource_library.create",
  "resource_library.update",
  "resource_library.delete",
]

describe("MCP endpoint", () => {
  let app: INestApplication<App>
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let baseUrl: string
  let endpointUrl: URL
  let authSubject = "oidc|123"
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [McpEndpointModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    repositories = setup.getAllRepositories()
    expectActivityCreated = bindExpectActivityCreated(repositories.activityRepository)
    await ensureRbacCatalog(setup.module)
    app = setup.module.createNestApplication()
    configureGlobalPrefix(app)
    baseUrl = await listenOnLoopback(app)
    endpointUrl = new URL(`${baseUrl}/api/mcp`)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    resetRateLimits(app)
    authSubject = "oidc|123"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async (
    organizationRole: OrganizationRoleKey = "org_owner",
    projectRole: ProjectRoleKey = "project_owner",
  ) => {
    const { user, organization, project } = await createOrganizationWithProject(repositories, {
      organizationMembership: { roleKeys: [organizationRole] },
      projectMembership: { roleKeys: [projectRole] },
    })
    authSubject = user.authSubject!
    return { user, organization, project }
  }

  /** A grant through the real flow: registration, consent as the current user, code exchange. */
  const grantAccess = async (
    projectIds: string[],
    permissions: OAuthGrantablePermission[] = ALL_PERMISSIONS,
  ) => (await obtainTokens(baseUrl, { projectIds, permissions })).accessToken

  const connect = async (accessToken: string, era: ProtocolEra = "2026-07-28") => {
    const client = new Client(
      { name: "e2e-test-client", version: "1.0.0" },
      era === "2026-07-28" ? { versionNegotiation: { mode: { pin: "2026-07-28" } } } : {},
    )
    const transport = new StreamableHTTPClientTransport(endpointUrl, {
      requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    })
    await client.connect(transport)
    return client
  }

  /** A new agent is a draft: put its first version in production, as the studio's Publish does. */
  const publishFirstVersion = async (agentId: string) => {
    const agent = await setup.getRepository(Agent).findOneByOrFail({ id: agentId })
    await setup.module.get(AgentSettingsService).publish({
      connectScope: { organizationId: agent.organizationId, projectId: agent.projectId },
      agentId,
      revision: 1,
    })
  }

  const postToolsList = (accessToken?: string) => {
    const call = request(baseUrl)
      .post("/api/mcp")
      .set("Accept", "application/json, text/event-stream")
    if (accessToken) call.set("Authorization", `Bearer ${accessToken}`)
    return call.send({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  }

  describe("authentication", () => {
    it("answers 401 with a challenge naming the protected resource metadata", async () => {
      const response = await postToolsList()

      expect(response.status).toBe(401)
      expect(response.headers["www-authenticate"]).toBe(
        `Bearer resource_metadata="${endpointUrl.origin}/.well-known/oauth-protected-resource/api/mcp"`,
      )
    })

    it("names the API's authorization server in the protected resource metadata", async () => {
      const response = await request(baseUrl).get("/.well-known/oauth-protected-resource/api/mcp")

      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({
        resource: endpointUrl.toString(),
        authorization_servers: [`${baseUrl}/api/oauth`],
        scopes_supported: ALL_PERMISSIONS,
      })
    })

    it("refuses a web app token", async () => {
      await createContext()

      const response = await postToolsList("token")

      expect(response.status).toBe(401)
      expect(response.headers["www-authenticate"]).toContain('error="invalid_token"')
    })

    it("stops at once when the person revokes the grant", async () => {
      const { project } = await createContext()
      const accessToken = await grantAccess([project.id])
      const [grant] = (
        await request(baseUrl).get("/api/oauth/grants").set("Authorization", "Bearer token")
      ).body.data

      await request(baseUrl)
        .delete(`/api/oauth/grants/${grant.id}`)
        .set("Authorization", "Bearer token")

      expect((await postToolsList(accessToken)).status).toBe(401)
    })
  })

  describe.each<ProtocolEra>(["2026-07-28", "2025"])("over protocol %s", (era) => {
    it("lists the tools", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]), era)

      const { tools } = await client.listTools()

      expect(client.getInstructions()).toContain("paired fictional cases")
      for (const name of ["create_agent", "update_agent"]) {
        const tool = tools.find((candidate) => candidate.name === name)
        expect(tool?.inputSchema.properties?.instructions).toMatchObject({
          description: expect.stringContaining("Shared conversation rules"),
        })
      }
      expect(tools.map((tool) => tool.name).sort()).toEqual([
        "add_dataset_records",
        "add_resource",
        "create_agent",
        "create_evaluation_dataset",
        "create_evaluation_dataset_subset",
        "create_resource_library",
        "delete_resource",
        "delete_resource_library",
        "duplicate_agent",
        "duplicate_evaluation_dataset",
        "get_agent",
        "get_evaluation_run",
        "list_agents",
        "list_dataset_records",
        "list_evaluation_datasets",
        "list_evaluation_run_records",
        "list_evaluation_runs",
        "list_judge_instructions",
        "list_projects",
        "list_resource_libraries",
        "run_evaluation",
        "save_agent_version",
        "save_judge_instructions",
        "update_agent",
        "update_evaluation_run_description",
        "update_resource",
        "update_resource_library",
      ])
      await client.close()
    })

    it("lists the granted projects", async () => {
      const { organization, project } = await createContext()
      const client = await connect(await grantAccess([project.id]), era)

      const result = await client.callTool({ name: "list_projects", arguments: {} })

      expect(result.structuredContent).toEqual({
        projects: [
          {
            id: project.id,
            name: project.name,
            organizationId: organization.id,
            organizationName: organization.name,
            canCreateAgents: true,
          },
        ],
      })
      await client.close()
    })

    it("creates an agent as a draft that nothing uses until it is published", async () => {
      const { organization, project, user } = await createContext()
      const client = await connect(await grantAccess([project.id]), era)

      const result = await client.callTool({
        name: "create_agent",
        arguments: {
          projectId: project.id,
          name: "Helpful Assistant",
          instructions: "Answer questions about the product.",
          model: AgentModel.Gemini35Flash,
        },
      })

      expect(result.isError).toBeFalsy()
      const { agent } = result.structuredContent as { agent: { id: string } }
      expect(agent).toMatchObject({
        name: "Helpful Assistant",
        type: "conversation",
        projectId: project.id,
        organizationId: organization.id,
        published: false,
      })
      const savedAgent = await setup.getRepository(Agent).findOneBy({ id: agent.id })
      expect(savedAgent?.name).toBe("Helpful Assistant")
      const agentSettings = await setup
        .getRepository(AgentSettings)
        .findOneBy({ agentId: agent.id, revision: 1 })
      expect(agentSettings).toMatchObject({
        instructions: "Answer questions about the product.",
        model: AgentModel.Gemini35Flash,
        isDraft: true,
        isProduction: false,
      })
      await expectActivityCreated("agent.create", {
        userId: user.id,
        organizationId: organization.id,
        projectId: project.id,
      })
      await client.close()
    })
  })

  describe("update_agent", () => {
    const createTestAgent = async (client: Client, projectId: string) => {
      const result = await client.callTool({
        name: "create_agent",
        arguments: {
          projectId,
          name: "Helpful Assistant",
          instructions: "Answer questions about the product.",
          model: AgentModel.Gemini35FlashLite,
        },
      })
      const agentId = (result.structuredContent as { agent: { id: string } }).agent.id
      await publishFirstVersion(agentId)
      return agentId
    }

    it("lists the agents the person can change", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)

      const result = await client.callTool({
        name: "list_agents",
        arguments: { projectId: project.id },
      })

      expect(result.structuredContent).toMatchObject({
        agents: [
          {
            id: agentId,
            name: "Helpful Assistant",
            model: AgentModel.Gemini35FlashLite,
            canUpdate: true,
          },
        ],
      })
      await client.close()
    })

    it("switches the model in a draft, leaving the published version", async () => {
      const { project, user } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)

      const result = await client.callTool({
        name: "update_agent",
        arguments: { agentId, model: AgentModel.Gemini38Flash },
      })

      expect(result.isError).toBeFalsy()
      expect(result.structuredContent).toMatchObject({
        agent: {
          id: agentId,
          model: AgentModel.Gemini38Flash,
          draftRevision: 2,
          published: true,
          canDuplicate: true,
        },
      })
      const revisions = await setup
        .getRepository(AgentSettings)
        .find({ where: { agentId }, order: { revision: "ASC" } })
      expect(
        revisions.map((revision) => [revision.revision, revision.isDraft, revision.model]),
      ).toEqual([
        [1, false, AgentModel.Gemini35FlashLite],
        [2, true, AgentModel.Gemini38Flash],
      ])
      await expectActivityCreated("agentSettings.update", {
        userId: user.id,
        projectId: project.id,
        entityId: agentId,
        entityType: "agent",
      })
      await client.close()
    })

    it("refuses without the agent.settings.draft.update grant", async () => {
      const { project } = await createContext()
      const client = await connect(
        await grantAccess([project.id], ["project.read", "agent.create"]),
      )
      const agentId = await createTestAgent(client, project.id)

      const listed = await client.callTool({
        name: "list_agents",
        arguments: { projectId: project.id },
      })
      const result = await client.callTool({
        name: "update_agent",
        arguments: { agentId, model: AgentModel.Gemini38Flash },
      })

      expect(listed.structuredContent).toMatchObject({
        agents: [{ id: agentId, canUpdate: false }],
      })
      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: AGENT_NOT_FOUND_ERROR }])
      await client.close()
    })

    it("adds to an existing draft instead of starting another one", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)

      await client.callTool({
        name: "update_agent",
        arguments: { agentId, model: AgentModel.Gemini38Flash },
      })
      await client.callTool({
        name: "update_agent",
        arguments: { agentId, instructions: "Answer briefly." },
      })

      const revisions = await setup
        .getRepository(AgentSettings)
        .find({ where: { agentId }, order: { revision: "ASC" } })
      expect(revisions).toHaveLength(2)
      expect(revisions[1]).toMatchObject({
        isDraft: true,
        model: AgentModel.Gemini38Flash,
        instructions: "Answer briefly.",
      })
      await client.close()
    })

    it("error when model is not available", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)

      const result = await client.callTool({
        name: "update_agent",
        arguments: { agentId, model: AgentModel.Gemini25Flash },
      })

      expect(result.isError).toBe(true)
      expect(result.content).toEqual([
        { type: "text", text: `Model ${AgentModel.Gemini25Flash} is no longer available` },
      ])
      await client.close()
    })
  })

  describe("save_agent_version", () => {
    const createTestAgent = async (client: Client, projectId: string) => {
      const result = await client.callTool({
        name: "create_agent",
        arguments: {
          projectId,
          name: "Helpful Assistant",
          instructions: "Answer questions about the product.",
          model: AgentModel.Gemini35FlashLite,
        },
      })
      const agentId = (result.structuredContent as { agent: { id: string } }).agent.id
      await publishFirstVersion(agentId)
      return agentId
    }

    const listRevisions = async (agentId: string) =>
      (
        await setup
          .getRepository(AgentSettings)
          .find({ where: { agentId }, order: { revision: "ASC" } })
      ).map((revision) => [revision.revision, revision.isDraft, revision.isProduction])

    it("saves the draft as a version, leaving the version in production", async () => {
      const { project, user } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)
      await client.callTool({
        name: "update_agent",
        arguments: { agentId, instructions: "Answer in two sentences." },
      })

      const result = await client.callTool({
        name: "save_agent_version",
        arguments: {
          agentId,
          name: "Shorter answers",
          description: "Asks the agent to answer in two sentences",
        },
      })

      expect(result.isError).toBeFalsy()
      expect(result.structuredContent).toMatchObject({
        agent: { id: agentId, published: true, savedRevision: 2, savedRevisionIsProduction: false },
      })
      expect(await listRevisions(agentId)).toEqual([
        [1, false, true],
        [2, false, false],
      ])
      const saved = await setup
        .getRepository(AgentSettings)
        .findOneByOrFail({ agentId, revision: 2 })
      expect(saved).toMatchObject({
        revisionName: "Shorter answers",
        revisionDesc: "Asks the agent to answer in two sentences",
      })
      await expectActivityCreated("agentSettings.create", {
        userId: user.id,
        projectId: project.id,
        entityId: agentId,
        entityType: "agent",
      })
      const details = await client.callTool({ name: "get_agent", arguments: { agentId } })
      expect(details.structuredContent).toMatchObject({
        agent: {
          publishedVersion: { revision: 1 },
          draft: null,
          revisions: [
            { revision: 2, isDraft: false, isProduction: false, name: "Shorter answers" },
            { revision: 1, isDraft: false, isProduction: true },
          ],
        },
      })
      await client.close()
    })

    it("never puts the first saved version of a copy in production", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)
      const duplicated = await client.callTool({
        name: "duplicate_agent",
        arguments: { agentId, name: "Helpful Assistant (copy)" },
      })
      const copyId = (duplicated.structuredContent as { agent: { id: string } }).agent.id

      const result = await client.callTool({
        name: "save_agent_version",
        arguments: { agentId: copyId, name: "First version" },
      })

      expect(result.isError).toBeFalsy()
      expect(result.structuredContent).toMatchObject({
        agent: {
          id: copyId,
          published: false,
          savedRevision: 1,
          savedRevisionIsProduction: false,
        },
      })
      expect(await listRevisions(copyId)).toEqual([[1, false, false]])
      await client.close()
    })

    it("explains that there is no draft to save", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)

      const result = await client.callTool({
        name: "save_agent_version",
        arguments: { agentId, name: "Nothing new" },
      })

      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: NO_DRAFT_TO_SAVE_ERROR }])
      expect(await listRevisions(agentId)).toEqual([[1, false, true]])
      await client.close()
    })

    it("refuses without the agent.settings.draft.update grant", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)
      await client.callTool({
        name: "update_agent",
        arguments: { agentId, instructions: "Answer in two sentences." },
      })
      const restricted = await connect(
        await grantAccess([project.id], ["project.read", "agent.create"]),
      )

      const result = await restricted.callTool({
        name: "save_agent_version",
        arguments: { agentId, name: "Shorter answers" },
      })

      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: AGENT_NOT_FOUND_ERROR }])
      expect(await listRevisions(agentId)).toEqual([
        [1, false, true],
        [2, true, false],
      ])
      await client.close()
      await restricted.close()
    })
  })

  describe("duplicate_agent", () => {
    const createTestAgent = async (client: Client, projectId: string) => {
      const result = await client.callTool({
        name: "create_agent",
        arguments: {
          projectId,
          name: "Helpful Assistant",
          instructions: "Answer questions about the product.",
          model: AgentModel.Gemini35FlashLite,
        },
      })
      const agentId = (result.structuredContent as { agent: { id: string } }).agent.id
      await publishFirstVersion(agentId)
      return agentId
    }

    it("copies an agent into a draft that nothing uses until it is published", async () => {
      const { organization, project, user } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)

      const result = await client.callTool({
        name: "duplicate_agent",
        arguments: { agentId, name: "Helpful Assistant (copy)" },
      })

      expect(result.isError).toBeFalsy()
      const { agent: copy } = result.structuredContent as { agent: { id: string } }
      expect(copy).toMatchObject({
        name: "Helpful Assistant (copy)",
        type: "conversation",
        model: AgentModel.Gemini35FlashLite,
        published: false,
        draftRevision: 1,
        canUpdate: true,
        canDuplicate: true,
      })
      expect(copy.id).not.toBe(agentId)
      const copyRevisions = await setup
        .getRepository(AgentSettings)
        .find({ where: { agentId: copy.id } })
      expect(
        copyRevisions.map((revision) => [
          revision.revision,
          revision.isDraft,
          revision.instructions,
        ]),
      ).toEqual([[1, true, "Answer questions about the product."]])
      await expectActivityCreated("agent.duplicate", {
        userId: user.id,
        organizationId: organization.id,
        projectId: project.id,
        entityId: agentId,
        entityType: "agent",
      })
      await client.close()
    })

    it("lists the copy as unpublished, next to the original", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)
      const duplicated = await client.callTool({
        name: "duplicate_agent",
        arguments: { agentId, name: "Helpful Assistant (copy)" },
      })
      const copyId = (duplicated.structuredContent as { agent: { id: string } }).agent.id

      const result = await client.callTool({
        name: "list_agents",
        arguments: { projectId: project.id },
      })

      expect(result.isError).toBeFalsy()
      const { agents } = result.structuredContent as {
        agents: Array<{ id: string; published: boolean; canDuplicate: boolean }>
      }
      const publishedById = Object.fromEntries(agents.map((agent) => [agent.id, agent.published]))
      expect(publishedById).toEqual({ [agentId]: true, [copyId]: false })
      expect(agents.every((agent) => agent.canDuplicate)).toBe(true)
      await client.close()
    })

    it("refuses without the agent.create grant", async () => {
      const { project } = await createContext()
      const agentId = await createTestAgent(
        await connect(await grantAccess([project.id])),
        project.id,
      )
      const client = await connect(
        await grantAccess([project.id], ["project.read", "agent.settings.draft.update"]),
      )

      const listed = await client.callTool({
        name: "list_agents",
        arguments: { projectId: project.id },
      })
      const result = await client.callTool({
        name: "duplicate_agent",
        arguments: { agentId, name: "Helpful Assistant (copy)" },
      })

      expect(listed.structuredContent).toMatchObject({
        agents: [{ id: agentId, canDuplicate: false }],
      })
      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: AGENT_NOT_DUPLICABLE_ERROR }])
      expect(await setup.getRepository(Agent).count()).toBe(1)
      await client.close()
    })

    it("refuses an agent of a project outside the grant", async () => {
      const { project, user } = await createContext()
      const agentId = await createTestAgent(
        await connect(await grantAccess([project.id])),
        project.id,
      )
      const { project: otherProject } = await createOrganizationWithProject(repositories)
      await addUserToProject({
        repositories,
        project: otherProject,
        user,
        membership: { roleKeys: ["project_owner"] },
      })
      authSubject = user.authSubject!
      const client = await connect(await grantAccess([otherProject.id]))

      const result = await client.callTool({
        name: "duplicate_agent",
        arguments: { agentId, name: "Helpful Assistant (copy)" },
      })

      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: AGENT_NOT_DUPLICABLE_ERROR }])
      await client.close()
    })

    it("explains why a name too short is refused", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))
      const agentId = await createTestAgent(client, project.id)

      const result = await client.callTool({
        name: "duplicate_agent",
        arguments: { agentId, name: "ab" },
      })

      expect(result.isError).toBe(true)
      // The input schema names the field and the minimum, whatever the SDK's wording.
      expect(result.content).toEqual([{ type: "text", text: expect.stringMatching(/name.*3/s) }])
      expect(await setup.getRepository(Agent).count()).toBe(1)
      await client.close()
    })

    it.each([
      {
        case: "a project owner who is only a member of the agent",
        project: "project_owner",
        agent: "agent_member",
      },
      {
        case: "an agent owner who cannot create agents in the project",
        project: "project_member",
        agent: "agent_owner",
      },
    ] as const)("refuses $case, even with the whole grant", async (roles) => {
      const { user, agent } = await createOrganizationWithAgent(repositories, {
        organizationMembership: { roleKeys: ["org_member"] },
        projectMembership: { roleKeys: [roles.project] },
        agentMembership: { roleKeys: [roles.agent] },
      })
      authSubject = user.authSubject!
      const client = await connect(await grantAccess([agent.projectId]))

      const listed = await client.callTool({
        name: "list_agents",
        arguments: { projectId: agent.projectId },
      })
      const result = await client.callTool({
        name: "duplicate_agent",
        arguments: { agentId: agent.id, name: "Helpful Assistant (copy)" },
      })

      expect(listed.structuredContent).toMatchObject({
        agents: [{ id: agent.id, canDuplicate: false }],
      })
      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: AGENT_NOT_DUPLICABLE_ERROR }])
      expect(await setup.getRepository(Agent).count()).toBe(1)
      await client.close()
    })

    it.each([
      { case: "hides it from an agent member", agent: "agent_member", listed: false },
      { case: "shows it to its owner", agent: "agent_owner", listed: true },
    ] as const)("lists a never-published agent only to people who see its draft: $case", async (roles) => {
      const { user, agent } = await createOrganizationWithAgent(repositories, {
        organizationMembership: { roleKeys: ["org_member"] },
        projectMembership: { roleKeys: ["project_member"] },
        agentMembership: { roleKeys: [roles.agent] },
        agentSettings: { isDraft: true },
      })
      authSubject = user.authSubject!
      const client = await connect(await grantAccess([agent.projectId]))

      const result = await client.callTool({
        name: "list_agents",
        arguments: { projectId: agent.projectId },
      })

      expect(result.structuredContent).toEqual({
        agents: roles.listed ? [expect.objectContaining({ id: agent.id, published: false })] : [],
      })
      await client.close()
    })
  })

  describe("resource libraries", () => {
    type ToolLibrary = {
      id: string
      title: string
      resources: Array<Record<string, unknown> & { id: string }>
    }
    const libraryOf = (result: Awaited<ReturnType<Client["callTool"]>>) =>
      (result.structuredContent as { resourceLibrary: ToolLibrary }).resourceLibrary
    const findLibrary = (id: string) => repositories.resourceLibraryRepository.findOneBy({ id })

    it("creates a library, then adds, changes and removes a link", async () => {
      const { organization, project, user } = await createContext()
      const client = await connect(await grantAccess([project.id]))

      const created = await client.callTool({
        name: "create_resource_library",
        arguments: { projectId: project.id, title: "Product guides" },
      })
      expect(created.isError).toBeFalsy()
      const resourceLibraryId = libraryOf(created).id
      expect(libraryOf(created)).toMatchObject({
        title: "Product guides",
        resources: [],
        canUpdate: true,
        canDelete: true,
      })
      await expectActivityCreated("resourceLibrary.create", {
        userId: user.id,
        organizationId: organization.id,
        projectId: project.id,
      })

      const added = await client.callTool({
        name: "add_resource",
        arguments: {
          projectId: project.id,
          resourceLibraryId,
          title: "Pricing",
          url: "https://example.com/pricing",
          matchingHints: "price, cost, plans",
        },
      })
      expect(added.isError).toBeFalsy()
      const [resource] = libraryOf(added).resources
      expect(resource).toEqual({
        id: expect.any(String),
        title: "Pricing",
        description: "",
        matchingHints: "price, cost, plans",
        linkType: "url",
        url: "https://example.com/pricing",
        fileName: null,
      })
      await expectActivityCreated("resourceLibrary.addResource", {
        userId: user.id,
        entityId: resourceLibraryId,
        entityType: "resourceLibrary",
      })

      const updated = await client.callTool({
        name: "update_resource",
        arguments: {
          projectId: project.id,
          resourceLibraryId,
          resourceId: resource!.id,
          description: "Plans and prices.",
          matchingHints: null,
        },
      })
      expect(updated.isError).toBeFalsy()
      expect((await findLibrary(resourceLibraryId))?.resources).toMatchObject([
        {
          id: resource!.id,
          title: "Pricing",
          description: "Plans and prices.",
          linkType: "url",
          url: "https://example.com/pricing",
        },
      ])

      const deleted = await client.callTool({
        name: "delete_resource",
        arguments: { projectId: project.id, resourceLibraryId, resourceId: resource!.id },
      })
      expect(deleted.isError).toBeFalsy()
      expect((await findLibrary(resourceLibraryId))?.resources).toEqual([])
      await expectActivityCreated("resourceLibrary.deleteResource", {
        entityId: resourceLibraryId,
      })
      await client.close()
    })

    it("lists the libraries, naming a file without its storage path", async () => {
      const { organization, project } = await createContext()
      const fileResource = buildResource({
        title: "Handbook",
        linkType: "file",
        document: await createResourceFileForProject({
          repositories,
          organization,
          project,
          document: { fileName: "handbook.pdf" },
        }),
      })
      const library = await createResourceLibraryForProject({
        repositories,
        organization,
        project,
        params: { resourceLibrary: { title: "Guides", resources: [fileResource] } },
      })
      const client = await connect(await grantAccess([project.id]))

      const result = await client.callTool({
        name: "list_resource_libraries",
        arguments: { projectId: project.id },
      })

      expect(result.structuredContent).toMatchObject({
        resourceLibraries: [
          {
            id: library.id,
            title: "Guides",
            resources: [
              {
                id: fileResource.id,
                title: "Handbook",
                description: fileResource.description,
                matchingHints: null,
                linkType: "file",
                url: null,
                fileName: "handbook.pdf",
              },
            ],
            canUpdate: true,
            canDelete: true,
          },
        ],
        canCreate: true,
      })
      await client.close()
    })

    it("turns a file resource into a link when given a url", async () => {
      const { organization, project } = await createContext()
      const fileResource = buildResource({
        linkType: "file",
        document: await createResourceFileForProject({ repositories, organization, project }),
      })
      const library = await createResourceLibraryForProject({
        repositories,
        organization,
        project,
        params: { resourceLibrary: { resources: [fileResource] } },
      })
      const client = await connect(await grantAccess([project.id]))

      const result = await client.callTool({
        name: "update_resource",
        arguments: {
          projectId: project.id,
          resourceLibraryId: library.id,
          resourceId: fileResource.id,
          url: "https://example.com/b",
        },
      })

      expect(result.isError).toBeFalsy()
      expect((await findLibrary(library.id))?.resources).toMatchObject([
        {
          id: fileResource.id,
          title: fileResource.title,
          description: fileResource.description,
          linkType: "url",
          url: "https://example.com/b",
          documentId: null,
        },
      ])
      await client.close()
    })

    it("renames and deletes a library", async () => {
      const { organization, project } = await createContext()
      const library = await createResourceLibraryForProject({ repositories, organization, project })
      const client = await connect(await grantAccess([project.id]))

      const renamed = await client.callTool({
        name: "update_resource_library",
        arguments: { projectId: project.id, resourceLibraryId: library.id, title: "Support" },
      })
      expect(libraryOf(renamed).title).toBe("Support")

      const deleted = await client.callTool({
        name: "delete_resource_library",
        arguments: { projectId: project.id, resourceLibraryId: library.id },
      })

      expect(deleted.structuredContent).toEqual({ deletedResourceLibraryId: library.id })
      expect(await findLibrary(library.id)).toBeNull()
      await expectActivityCreated("resourceLibrary.delete", {
        entityId: library.id,
        entityType: "resourceLibrary",
      })
      await client.close()
    })

    it("says which resource is missing apart from which library is", async () => {
      const { organization, project } = await createContext()
      const library = await createResourceLibraryForProject({ repositories, organization, project })
      const client = await connect(await grantAccess([project.id]))

      const missingResource = await client.callTool({
        name: "delete_resource",
        arguments: {
          projectId: project.id,
          resourceLibraryId: library.id,
          resourceId: "00000000-0000-4000-8000-000000000000",
        },
      })
      const missingLibrary = await client.callTool({
        name: "update_resource_library",
        arguments: {
          projectId: project.id,
          resourceLibraryId: "00000000-0000-4000-8000-000000000000",
          title: "Support",
        },
      })

      expect(missingResource.content).toEqual([{ type: "text", text: RESOURCE_NOT_FOUND_ERROR }])
      expect(missingLibrary.content).toEqual([
        { type: "text", text: RESOURCE_LIBRARY_NOT_FOUND_ERROR },
      ])
      await client.close()
    })

    it("refuses changes without the resource_library.update grant", async () => {
      const { organization, project } = await createContext()
      const library = await createResourceLibraryForProject({ repositories, organization, project })
      const client = await connect(
        await grantAccess([project.id], ["project.read", "resource_library.read"]),
      )

      const listed = await client.callTool({
        name: "list_resource_libraries",
        arguments: { projectId: project.id },
      })
      const result = await client.callTool({
        name: "add_resource",
        arguments: {
          projectId: project.id,
          resourceLibraryId: library.id,
          title: "Pricing",
          url: "https://example.com/pricing",
        },
      })

      expect(listed.structuredContent).toMatchObject({
        resourceLibraries: [{ id: library.id, canUpdate: false, canDelete: false }],
        canCreate: false,
      })
      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: RESOURCE_LIBRARY_NOT_FOUND_ERROR }])
      expect((await findLibrary(library.id))?.resources).toEqual(library.resources)
      await client.close()
    })

    it("refuses a project member, even with the whole grant", async () => {
      const { organization, project } = await createContext("org_member", "project_member")
      const library = await createResourceLibraryForProject({ repositories, organization, project })
      const client = await connect(await grantAccess([project.id]))

      const listed = await client.callTool({
        name: "list_resource_libraries",
        arguments: { projectId: project.id },
      })
      const deleted = await client.callTool({
        name: "delete_resource_library",
        arguments: { projectId: project.id, resourceLibraryId: library.id },
      })

      expect(listed.content).toEqual([
        { type: "text", text: RESOURCE_LIBRARY_PROJECT_NOT_FOUND_ERROR },
      ])
      expect(deleted.content).toEqual([{ type: "text", text: RESOURCE_LIBRARY_NOT_FOUND_ERROR }])
      expect(await findLibrary(library.id)).not.toBeNull()
      await client.close()
    })

    it("refuses a library of a project outside the grant", async () => {
      const { project, user } = await createContext()
      const { organization: otherOrganization, project: otherProject } =
        await createOrganizationWithProject(repositories)
      await addUserToProject({
        repositories,
        project: otherProject,
        user,
        membership: { roleKeys: ["project_owner"] },
      })
      authSubject = user.authSubject!
      const otherLibrary = await createResourceLibraryForProject({
        repositories,
        organization: otherOrganization,
        project: otherProject,
      })
      const client = await connect(await grantAccess([project.id]))

      const outsideGrant = await client.callTool({
        name: "delete_resource_library",
        arguments: { projectId: otherProject.id, resourceLibraryId: otherLibrary.id },
      })
      const wrongProject = await client.callTool({
        name: "delete_resource_library",
        arguments: { projectId: project.id, resourceLibraryId: otherLibrary.id },
      })

      expect(outsideGrant.content).toEqual([
        { type: "text", text: RESOURCE_LIBRARY_NOT_FOUND_ERROR },
      ])
      expect(wrongProject.content).toEqual([
        { type: "text", text: RESOURCE_LIBRARY_NOT_FOUND_ERROR },
      ])
      expect(await findLibrary(otherLibrary.id)).not.toBeNull()
      await client.close()
    })
  })

  describe("what the grant allows", () => {
    it("hides the projects outside the grant", async () => {
      const { project, user } = await createContext()
      const { project: otherProject } = await createOrganizationWithProject(repositories)
      await addUserToProject({
        repositories,
        project: otherProject,
        user,
        membership: { roleKeys: ["project_owner"] },
      })
      authSubject = user.authSubject!
      const client = await connect(await grantAccess([project.id]))

      const result = await client.callTool({ name: "list_projects", arguments: {} })
      const creation = await client.callTool({
        name: "create_agent",
        arguments: { projectId: otherProject.id, name: "Helpful Assistant", instructions: "Help." },
      })

      expect(result.structuredContent).toMatchObject({ projects: [{ id: project.id }] })
      expect(creation.content).toEqual([{ type: "text", text: PROJECT_NOT_FOUND_ERROR }])
      await client.close()
    })

    it("does not create agents without the agent.create grant", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id], ["project.read"]))

      const projects = await client.callTool({ name: "list_projects", arguments: {} })
      const creation = await client.callTool({
        name: "create_agent",
        arguments: { projectId: project.id, name: "Helpful Assistant", instructions: "Help." },
      })

      expect(projects.structuredContent).toMatchObject({
        projects: [{ id: project.id, canCreateAgents: false }],
      })
      expect(creation.isError).toBe(true)
      expect(await setup.getRepository(Agent).count()).toBe(0)
      await client.close()
    })

    it("does not create agents for a project member, even with the grant", async () => {
      const { project } = await createContext("org_member", "project_member")
      const client = await connect(await grantAccess([project.id]))

      const result = await client.callTool({
        name: "create_agent",
        arguments: { projectId: project.id, name: "Helpful Assistant", instructions: "Help." },
      })

      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: "text", text: PROJECT_NOT_FOUND_ERROR }])
      expect(await setup.getRepository(Agent).count()).toBe(0)
      await client.close()
    })

    it("gives an agent created without instructions the platform's defaults", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))

      const result = await client.callTool({
        name: "create_agent",
        arguments: { projectId: project.id, name: "Helpful Assistant" },
      })

      expect(result.isError).toBeFalsy()
      const { agent } = result.structuredContent as { agent: { id: string } }
      const agentSettings = await setup
        .getRepository(AgentSettings)
        .findOneByOrFail({ agentId: agent.id, revision: 1 })
      expect(agentSettings.instructions).toContain(
        "Always answer in the language of the user's last message.",
      )
      await client.close()
    })

    it("gives an extraction agent created without an output schema an example schema", async () => {
      const { project } = await createContext()
      const client = await connect(await grantAccess([project.id]))

      const result = await client.callTool({
        name: "create_agent",
        arguments: {
          projectId: project.id,
          name: "Summary Extractor",
          type: "extraction",
          instructions: "Extract a title and a summary.",
        },
      })

      expect(result.isError).toBeFalsy()
      const { agent } = result.structuredContent as { agent: { id: string } }
      const agentSettings = await setup
        .getRepository(AgentSettings)
        .findOneByOrFail({ agentId: agent.id, revision: 1 })
      expect(agentSettings.instructions).toBe("Extract a title and a summary.")
      expect(agentSettings.outputJsonSchema).toMatchObject({ type: "object" })
      await client.close()
    })
  })
})
