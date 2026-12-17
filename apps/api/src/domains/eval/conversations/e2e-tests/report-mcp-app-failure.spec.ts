import { randomUUID } from "node:crypto"
import { EvalConversationsRoutes } from "@bayes-platform/eval-contracts"
import { type INestApplication, Logger } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { conversationAgentSessionFactory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.factory"
import { agentMessageFactory } from "@/domains/agents/shared/agent-session-messages/agent-messages.factory"
import { MCP_APP_FAILURE_LOG_MESSAGE } from "@/domains/agents/shared/agent-session-messages/mcp-app-failure-cause"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { addUserToReviewCampaign } from "@/domains/review-campaigns/memberships/review-campaign-membership.factory"
import { reviewCampaignFactory } from "@/domains/review-campaigns/review-campaign.factory"
import { mockOidcEmailForSub, setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../test/schema-request"
import { EvalModule } from "../../eval.module"

describe("Evaluation conversations - reportMcpAppFailure", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let warn: jest.SpyInstance

  let organizationId: string
  let projectId: string
  let agentId: string
  let agentSessionId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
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
    authSubject = `oidc|${randomUUID()}`
    warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {})
  })

  afterEach(() => {
    warn.mockRestore()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /** A tester's session in an active campaign, whose reply shows the card of an MCP App. */
  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      { agent: { type: "conversation" } },
    )
    const campaign = await repositories.reviewCampaignRepository.save(
      reviewCampaignFactory
        .active()
        .transient({ organization, project, agent, agentSettings })
        .build(),
    )
    const { user } = await addUserToReviewCampaign({
      repositories,
      organization,
      project,
      campaign,
      user: { authSubject, email: mockOidcEmailForSub(authSubject) },
    })
    const agentSession = await repositories.conversationAgentSessionRepository.save(
      conversationAgentSessionFactory
        .transient({ organization, project, agent, user })
        .reviewCampaignTester()
        .build({ campaignId: campaign.id }),
    )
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
    return { user, mcpServerId, reply }
  }

  const subject = async (payload: Record<string, unknown>) =>
    request({
      route: EvalConversationsRoutes.reportMcpAppFailure,
      pathParams: { organizationId, projectId, agentId, agentSessionId },
      token: "token",
      body: { payload },
    })

  const failureLogs = () =>
    warn.mock.calls.filter(([message]) => message === MCP_APP_FAILURE_LOG_MESSAGE)

  it("logs the failure with its probable cause and the MCP server of the tool call", async () => {
    const { user, mcpServerId, reply } = await createContext()

    const response = await subject({
      toolCallId: "call-1",
      step: "sandbox",
      probe: "no_answer",
      isOnline: true,
      sandboxOrigin: "https://abc.usercontent.example",
    })

    expectSchemaResponse(EvalConversationsRoutes.reportMcpAppFailure, response, 201)
    expect(response.body.data).toEqual({ success: true })
    expect(failureLogs()).toEqual([
      [
        MCP_APP_FAILURE_LOG_MESSAGE,
        expect.objectContaining({
          cause: "domain_unreachable",
          step: "sandbox",
          probe: "no_answer",
          sandboxOrigin: "https://abc.usercontent.example",
          organizationId,
          projectId,
          agentId,
          sessionId: agentSessionId,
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

  it("answers 400 for a step it does not know, and logs nothing", async () => {
    await createContext()

    const response = await subject({ toolCallId: "call-1", step: "elsewhere", isOnline: true })

    expect(response.status).toBe(400)
    expect(failureLogs()).toEqual([])
  })
})
