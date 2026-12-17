import { randomUUID } from "node:crypto"
import { DeskConversationsRoutes } from "@bayes-platform/desk-contracts"
import { type INestApplication, Logger } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentMessageFactory } from "@/domains/agents/shared/agent-session-messages/agent-messages.factory"
import { MCP_APP_FAILURE_LOG_MESSAGE } from "@/domains/agents/shared/agent-session-messages/mcp-app-failure-cause"
import { createOrganizationWithAgentSession } from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../test/schema-request"
import { DeskModule } from "../../desk.module"

const FAILURE_MESSAGE = MCP_APP_FAILURE_LOG_MESSAGE

describe("Desk conversations - reportMcpAppFailure", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let warn: jest.SpyInstance

  let organizationId: string
  let projectId: string
  let agentId: string
  let agentSessionId: string
  let authSubject = "oidc|123"

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [DeskModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testSchemaRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    authSubject = "oidc|123"
    warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {})
  })

  afterEach(() => {
    warn.mockRestore()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async () => {
    const context = await createOrganizationWithAgentSession({
      repositories,
      agentType: "conversation",
      params: { agentSession: { type: "live" } },
    })
    const { organization, project, user, agent, agentSettings, agentSession } = context
    const mcpServerId = randomUUID()
    const reply = await repositories.agentMessageRepository.save(
      agentMessageFactory
        .assistant()
        .transient({ organization, project, session: agentSession, agentSettings })
        .build({
          content: "",
          toolCalls: [
            {
              id: "call-1",
              name: "export_pdf",
              arguments: {},
              result: { content: [{ type: "text", text: "Exported" }] },
              mcpApp: { mcpServerId, resourceUri: "ui://pdf-export/mcp-app.html" },
            },
          ],
        }),
    )
    organizationId = organization.id
    projectId = project.id
    agentId = agent.id
    agentSessionId = agentSession.id
    authSubject = user.authSubject!
    return { ...context, mcpServerId, reply }
  }

  const subject = async (payload: Record<string, unknown>) =>
    request({
      route: DeskConversationsRoutes.reportMcpAppFailure,
      pathParams: { organizationId, projectId, agentId, agentSessionId },
      token: "token",
      body: { payload },
    })

  const failureLogs = () => warn.mock.calls.filter(([message]) => message === FAILURE_MESSAGE)

  it("logs the failure with its probable cause and the conversation it happened in", async () => {
    const { mcpServerId, reply, user } = await createContext()

    const response = await subject({
      toolCallId: "call-1",
      step: "sandbox",
      probe: "other_answer",
      isOnline: true,
      sandboxOrigin: "https://abc.usercontent.example",
    })

    expectSchemaResponse(DeskConversationsRoutes.reportMcpAppFailure, response, 201)
    expect(response.body.data).toEqual({ success: true })
    expect(failureLogs()).toEqual([
      [
        FAILURE_MESSAGE,
        expect.objectContaining({
          cause: "unexpected_answer",
          step: "sandbox",
          probe: "other_answer",
          sandboxOrigin: "https://abc.usercontent.example",
          organizationId,
          agentId,
          sessionId: agentSessionId,
          sessionType: "live",
          userId: user.id,
          toolCallId: "call-1",
          isKnownToolCall: true,
          agentMessageId: reply.id,
          toolName: "export_pdf",
          mcpServerId,
        }),
      ],
    ])
  })

  it("logs a tool call the conversation does not hold, and says it is unknown", async () => {
    await createContext()

    const response = await subject({ toolCallId: "call-9", step: "app", isOnline: true })

    expectSchemaResponse(DeskConversationsRoutes.reportMcpAppFailure, response, 201)
    expect(failureLogs()[0]?.[1]).toMatchObject({
      toolCallId: "call-9",
      isKnownToolCall: false,
      agentMessageId: null,
      toolName: null,
      mcpServerId: null,
    })
  })

  it("takes a report with no probe, for an app that did not initialize", async () => {
    await createContext()

    const response = await subject({ toolCallId: "call-1", step: "app", isOnline: true })

    expectSchemaResponse(DeskConversationsRoutes.reportMcpAppFailure, response, 201)
    expect(failureLogs()[0]?.[1]).toMatchObject({ cause: "app_failure", probe: null })
  })

  it("answers 400 for a step it does not know, and logs nothing", async () => {
    await createContext()

    const response = await subject({ toolCallId: "call-1", step: "elsewhere", isOnline: true })

    expect(response.status).toBe(400)
    expect(failureLogs()).toEqual([])
  })

  it("answers 400 for a field it does not know", async () => {
    await createContext()

    const response = await subject({
      toolCallId: "call-1",
      step: "app",
      isOnline: true,
      mcpServerId: randomUUID(),
    })

    expect(response.status).toBe(400)
  })
})
