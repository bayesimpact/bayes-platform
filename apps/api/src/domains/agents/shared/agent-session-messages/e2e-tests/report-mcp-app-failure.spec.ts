import { randomUUID } from "node:crypto"
import { AgentSessionMessagesRoutes } from "@bayes-platform/api-contracts"
import { mcpAppFailureInputSchema } from "@bayes-platform/chat-contracts"
import { type INestApplication, Logger } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { removeNullish } from "@/common/utils/remove-nullish"
import { ConversationAgentSessionsModule } from "@/domains/agents/conversation-agent-sessions/conversation-agent-sessions.module"
import { createOrganizationWithAgentSession } from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../test/rbac-test.helpers"
import { type Requester, testRequester } from "../../../../../../test/request"
import { agentMessageFactory } from "../agent-messages.factory"
import { MCP_APP_FAILURE_LOG_MESSAGE } from "../mcp-app-failure-cause"

describe("AgentSessionMessagesRoutes.reportMcpAppFailure", () => {
  let app: INestApplication<App>
  let request: Requester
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
      additionalImports: [ConversationAgentSessionsModule],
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

  /** A playground session whose reply shows the card of an MCP App. */
  const createContext = async () => {
    const { organization, user, project, agent, agentSettings, agentSession } =
      await createOrganizationWithAgentSession({ repositories, agentType: "conversation" })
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
    return { user, mcpServerId, reply }
  }

  const subject = async (payload: Record<string, unknown>) =>
    request({
      route: AgentSessionMessagesRoutes.playground.reportMcpAppFailure,
      pathParams: removeNullish({ organizationId, projectId, agentId, agentSessionId }),
      token: "token",
      // The cases below send what the schema refuses too, which the route's type does not allow.
      request: { payload } as never,
    })

  const failureLogs = () =>
    warn.mock.calls.filter(([message]) => message === MCP_APP_FAILURE_LOG_MESSAGE)

  /** Every signal a browser can send: what the Studio's chat posts at this path. */
  const fullReport = {
    toolCallId: "call-1",
    step: "sandbox",
    probe: "other_answer",
    isOnline: true,
    sandboxOrigin: "https://abc.usercontent.example",
  }

  it("logs the failure with its probable cause and the MCP server of the tool call", async () => {
    const { user, mcpServerId, reply } = await createContext()

    const response = await subject(fullReport)

    expect(response.status).toBe(201)
    expect(response.body.data).toEqual({ success: true })
    expect(failureLogs()).toEqual([
      [
        MCP_APP_FAILURE_LOG_MESSAGE,
        expect.objectContaining({
          cause: "unexpected_answer",
          step: "sandbox",
          probe: "other_answer",
          sandboxOrigin: "https://abc.usercontent.example",
          organizationId,
          projectId,
          agentId,
          sessionId: agentSessionId,
          sessionType: "playground",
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

  // This route has its own copy of the schema the Desk and Evaluation share, and the Studio's
  // chat sends it what that shared schema allows: the two must take and refuse the same reports.
  it.each([
    ["every signal", fullReport],
    ["no probe and no origin", { toolCallId: "call-1", step: "app", isOnline: true }],
    ["a step it does not know", { ...fullReport, step: "elsewhere" }],
    ["a probe it does not know", { ...fullReport, probe: "maybe" }],
    ["an origin that is not a URL", { ...fullReport, sandboxOrigin: "usercontent" }],
    ["a field it does not know", { ...fullReport, mcpServerId: randomUUID() }],
    ["no tool call", { ...fullReport, toolCallId: "" }],
    ["no online state", { toolCallId: "call-1", step: "app" }],
  ])("takes or refuses a report with %s as the chat's schema does", async (_name, payload) => {
    await createContext()

    const response = await subject(payload)

    const isAccepted = mcpAppFailureInputSchema.safeParse(payload).success
    expect(response.status).toBe(isAccepted ? 201 : 400)
    expect(failureLogs()).toHaveLength(isAccepted ? 1 : 0)
  })
})
