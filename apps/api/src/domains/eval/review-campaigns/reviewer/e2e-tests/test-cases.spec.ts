import { randomUUID } from "node:crypto"
import { EvalReviewerTestCasesRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import type { Repository } from "typeorm"
import { AUTH_ERRORS } from "@/common/errors/auth-errors"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { ActivitiesModule } from "@/domains/activities/activities.module"
import { conversationAgentSessionFactory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.factory"
import type { AgentMessage } from "@/domains/agents/shared/agent-session-messages/agent-message.entity"
import { agentMessageFactory } from "@/domains/agents/shared/agent-session-messages/agent-messages.factory"
import { EvaluationConversationDataset } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.entity"
import { evaluationConversationDatasetFactory } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.factory"
import { EvaluationConversationDatasetRecord } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.entity"
import {
  createOrganizationWithAgent,
  OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
} from "@/domains/organizations/organization.factory"
import { PermissionService } from "@/domains/rbac/permission.service"
import { EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION } from "@/domains/rbac/rbac.constants"
import {
  reviewCampaignMembershipFactory,
  saveReviewCampaignMembership,
} from "@/domains/review-campaigns/memberships/review-campaign-membership.factory"
import type { ReviewCampaignRoleKey } from "@/domains/review-campaigns/memberships/review-campaign-membership.types"
import { reviewCampaignFactory } from "@/domains/review-campaigns/review-campaign.factory"
import { reviewCampaignStatusErrorMessage } from "@/domains/review-campaigns/review-campaign-status"
import { userFactory } from "@/domains/users/user.factory"
import { AISDKMockProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-mock.provider"
import { setupUserGuardForTesting } from "../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../../test/request"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../../test/schema-request"
import { EvalModule } from "../../../eval.module"

const LAST_QUESTION = "Can I switch to the monthly plan and get the difference back?"

describe("Evaluation reviewer - Test cases", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let datasetRepository: Repository<EvaluationConversationDataset>
  let recordRepository: Repository<EvaluationConversationDatasetRecord>
  let mockProvider: AISDKMockProvider

  let pathParams: Record<string, string>
  let accessToken: string | undefined
  let authSubject: string
  let agentMessageId: string

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule, ActivitiesModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    datasetRepository = setup.getRepository(EvaluationConversationDataset)
    recordRepository = setup.getRepository(EvaluationConversationDatasetRecord)
    mockProvider = setup.module.get(AISDKMockProvider)
    app = setup.module.createNestApplication()
    await app.init()
    request = testSchemaRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    mockProvider.resetMock()
    accessToken = "token"
    authSubject = `oidc|${randomUUID()}`
    agentMessageId = randomUUID()
    pathParams = {
      organizationId: randomUUID(),
      projectId: randomUUID(),
      reviewCampaignId: randomUUID(),
      sessionId: randomUUID(),
    }
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /**
   * A tester's session of two exchanges in a campaign, a second session of the same campaign, and
   * a dataset of the project. The caller reviews the campaign and evaluates the project, unless
   * the options say otherwise.
   */
  const seedSession = async ({
    campaignStatus = "active",
    campaignRole = "review_campaign_reviewer",
    isEvaluator = true,
    lastAnswer: lastAnswerFields = {},
  }: {
    campaignStatus?: "draft" | "active" | "closed"
    campaignRole?: ReviewCampaignRoleKey | null
    isEvaluator?: boolean
    lastAnswer?: Partial<Pick<AgentMessage, "status" | "content">>
  } = {}) => {
    const { organization, project, agent, agentSettings, user } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        agent: { type: "conversation" },
        projectMembership: isEvaluator
          ? OWNER_EVALUATOR_PROJECT_MEMBERSHIP
          : { roleKeys: ["project_owner"] },
      },
    )
    const campaignFactories = {
      draft: reviewCampaignFactory,
      active: reviewCampaignFactory.active(),
      closed: reviewCampaignFactory.closed(),
    }
    const campaign = await repositories.reviewCampaignRepository.save(
      campaignFactories[campaignStatus]
        .transient({ organization, project, agent, agentSettings })
        .build(),
    )
    if (campaignRole) {
      await saveReviewCampaignMembership({
        repositories,
        membership: reviewCampaignMembershipFactory
          .withRoles(campaignRole)
          .transient({ organization, project, campaign, user })
          .build(),
      })
    }
    const tester = await repositories.userRepository.save(
      userFactory.build({ email: `tester-${randomUUID()}@example.com` }),
    )
    const buildSession = () =>
      conversationAgentSessionFactory
        .transient({ organization, project, agent, user: tester })
        .build({ campaignId: campaign.id, type: "review_campaign_tester" })
    const [session, otherSession] = [buildSession(), buildSession()]
    await repositories.conversationAgentSessionRepository.save([session, otherSession])

    const startedAt = Date.now()
    const exchanges: Partial<AgentMessage>[] = [
      { role: "user", content: "I bought the annual Pro plan on March 3." },
      { role: "assistant", content: "Thanks. What can I do for you?", status: "completed" },
      { role: "user", content: LAST_QUESTION },
      {
        role: "assistant",
        content: "Yes, the unused part is refunded to your card.",
        status: "completed",
        ...lastAnswerFields,
      },
    ]
    const messages = exchanges.map((fields, index) =>
      agentMessageFactory
        .transient({ organization, project, session, agentSettings })
        .build({ ...fields, createdAt: new Date(startedAt + index * 1000) }),
    )
    await repositories.agentMessageRepository.save(messages)
    const dataset = await datasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )

    agentMessageId = messages.at(-1)!.id
    pathParams = {
      organizationId: organization.id,
      projectId: project.id,
      reviewCampaignId: campaign.id,
      sessionId: session.id,
    }
    return { agent, dataset, session, otherSession }
  }

  const createOne = (payload: Record<string, unknown> = {}) =>
    request({
      route: EvalReviewerTestCasesRoutes.createOne,
      pathParams,
      token: accessToken,
      body: {
        payload: {
          datasetId: null,
          newDatasetName: "Billing questions",
          input: "Can I switch to the monthly plan?",
          expectedOutput: "Yes, from Settings › Billing.",
          comment: null,
          ...payload,
        },
      },
    })
  const draftInput = (inputMode: "conversation" | "lastMessage" | null = "lastMessage") =>
    request({
      route: EvalReviewerTestCasesRoutes.draftInput,
      pathParams,
      token: accessToken,
      body: { payload: { agentMessageId, inputMode } },
    })
  const draftExpectedOutput = (comment = "It names no screen") =>
    request({
      route: EvalReviewerTestCasesRoutes.draftExpectedOutput,
      pathParams,
      token: accessToken,
      body: { payload: { agentMessageId, comment } },
    })
  const anonymize = (text = "I am Alex, can I switch?") =>
    request({
      route: EvalReviewerTestCasesRoutes.anonymize,
      pathParams,
      token: accessToken,
      body: { payload: { agentMessageId, text } },
    })

  describe.each([
    ["createOne", () => createOne()],
    ["draftInput", () => draftInput()],
    ["draftExpectedOutput", () => draftExpectedOutput()],
    ["anonymize", () => anonymize()],
  ] as const)("%s", (_routeName, subject) => {
    it("requires an authentication token (401)", async () => {
      accessToken = undefined
      expectResponse(await subject(), 401, AUTH_ERRORS.NO_ACCESS_TOKEN)
    })

    it("refuses a malformed session id (400)", async () => {
      await seedSession()
      pathParams.sessionId = "not-a-uuid"
      expectResponse(await subject(), 400)
    })

    it("answers 404 for an unknown session", async () => {
      await seedSession()
      pathParams.sessionId = randomUUID()
      expectResponse(await subject(), 404)
    })

    it("forbids a reviewer who does not evaluate the project (403)", async () => {
      await seedSession({ isEvaluator: false })
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("forbids an evaluator who only tests the campaign (403)", async () => {
      await seedSession({ campaignRole: "review_campaign_tester" })
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("forbids an evaluator with no role in the campaign (403)", async () => {
      await seedSession({ campaignRole: null })
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("forbids a draft campaign (403)", async () => {
      await seedSession({ campaignStatus: "draft" })
      expectResponse(await subject(), 403, reviewCampaignStatusErrorMessage("draft"))
    })

    it("allows a closed campaign, as reading its sessions does", async () => {
      const { agent } = await seedSession({ campaignStatus: "closed" })
      mockProvider.addTextTurn(agent.id, "A drafted text.")
      expectResponse(await subject(), 201)
    })
  })

  it("does not find a message of another session of the campaign", async () => {
    const { otherSession } = await seedSession()
    pathParams.sessionId = otherSession.id

    expectResponse(await draftInput("conversation"), 404)
    expectResponse(await draftExpectedOutput(), 404)
    expectResponse(await anonymize(), 404)
    expect(mockProvider.getCalls()).toHaveLength(0)
  })

  it("drafts the input from a tester's conversation, and records the session it read", async () => {
    const { session } = await seedSession()

    const response = await draftInput("lastMessage")

    expectSchemaResponse(EvalReviewerTestCasesRoutes.draftInput, response, 201)
    expect(response.body.data).toEqual({
      inputMode: "lastMessage",
      input: LAST_QUESTION,
      lastUserMessage: LAST_QUESTION,
      earlierTurnCount: 1,
    })
    const activities = await setup.dataSource.query(
      `SELECT action, entity_id AS "entityId", entity_type AS "entityType" FROM activity`,
    )
    expect(activities).toEqual([
      {
        action: "reviewCampaignTestCase.draftInput",
        entityId: session.id,
        entityType: "agentSession",
      },
    ])
  })

  it("drafts the answer to aim for from what is wrong", async () => {
    const { agent } = await seedSession()
    mockProvider.addTextTurn(agent.id, "Yes, from Settings › Billing.")

    const response = await draftExpectedOutput("It names no screen")

    expectSchemaResponse(EvalReviewerTestCasesRoutes.draftExpectedOutput, response, 201)
    expect(response.body.data).toEqual({ expectedOutput: "Yes, from Settings › Billing." })
    expect(mockProvider.getCalls()[0]?.prompt).toContain("It names no screen")
  })

  it("takes the personal data out of a text", async () => {
    const { agent } = await seedSession()
    mockProvider.addTextTurn(agent.id, "I am [name], can I switch?")

    const response = await anonymize("I am Alex, can I switch?")

    expectSchemaResponse(EvalReviewerTestCasesRoutes.anonymize, response, 201)
    expect(response.body.data).toEqual({ text: "I am [name], can I switch?" })
  })

  it("refuses to draft from an answer that failed (422)", async () => {
    await seedSession({ lastAnswer: { status: "error", content: "Provider error 500" } })

    expectResponse(await draftInput(), 422)
  })

  it("saves a draft record from a review campaign in a dataset of the project", async () => {
    const { dataset } = await seedSession()

    const response = await createOne({
      datasetId: dataset.id,
      newDatasetName: null,
      comment: "Says where to switch.",
    })

    expectSchemaResponse(EvalReviewerTestCasesRoutes.createOne, response, 201)
    const [record] = await recordRepository.find()
    expect(response.body.data).toEqual({ datasetId: dataset.id, recordId: record?.id })
    expect(record).toMatchObject({
      evaluationConversationDatasetId: dataset.id,
      input: "Can I switch to the monthly plan?",
      expectedOutput: "Yes, from Settings › Billing.",
      comment: "Says where to switch.",
      origin: "review_campaign",
      status: "draft",
    })
  })

  it("creates the dataset with the record when it goes to a new one", async () => {
    await seedSession()

    const response = await createOne({ newDatasetName: " Billing questions " })

    expectResponse(response, 201)
    const created = await datasetRepository.findOneByOrFail({ id: response.body.data.datasetId })
    expect(created).toMatchObject({
      name: "Billing questions",
      projectId: pathParams.projectId,
    })
    expect(await recordRepository.countBy({ evaluationConversationDatasetId: created.id })).toBe(1)
  })

  it("does not save in a dataset of another project (404)", async () => {
    const { dataset: otherDataset } = await seedSession()
    authSubject = `oidc|${randomUUID()}`
    await seedSession()

    expectResponse(await createOne({ datasetId: otherDataset.id, newDatasetName: null }), 404)
    expect(await recordRepository.count()).toBe(0)
  })

  // No role holds the update permission without the create one today: the check is on its own.
  it("forbids a new dataset to a person who may not create one (403)", async () => {
    await seedSession()
    const permissionService = setup.module.get(PermissionService)
    const has = permissionService.has.bind(permissionService)
    jest
      .spyOn(permissionService, "has")
      .mockImplementation(async (userId, permission, resource) =>
        permission === EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION
          ? false
          : has(userId, permission, resource),
      )

    expectResponse(await createOne(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    expect(await datasetRepository.count()).toBe(1)
  })
})
