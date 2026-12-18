import { randomUUID } from "node:crypto"
import { EvalConversationsRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { AUTH_ERRORS } from "@/common/errors/auth-errors"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentFactory } from "@/domains/agents/agent.factory"
import { conversationAgentSessionFactory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.factory"
import { agentMessageFactory } from "@/domains/agents/shared/agent-session-messages/agent-messages.factory"
import {
  fakeSpeechServers,
  fakeSpeechToText,
  fakeTextToSpeech,
  giveAgentAVoice,
} from "@/domains/agents/shared/speech/speech.test-fakes"
import {
  FILE_STORAGE_SERVICE,
  type IFileStorage,
} from "@/domains/documents/storage/file-storage.interface"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { addUserToReviewCampaign } from "@/domains/review-campaigns/memberships/review-campaign-membership.factory"
import { reviewCampaignFactory } from "@/domains/review-campaigns/review-campaign.factory"
import { SPEECH_SERVERS } from "@/external/speech/speech.ports"
import { mockOidcEmailForSub, setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../test/request"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../test/schema-request"
import { EvalModule } from "../../eval.module"

describe("Evaluation conversations - dictation and reading a reply aloud", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let fileStorage: IFileStorage
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(SPEECH_SERVERS)
          .useValue(
            fakeSpeechServers({
              speechToText: fakeSpeechToText({ text: "Hello" }).speechToText,
              textToSpeech: fakeTextToSpeech({ audio: new Uint8Array([9, 8, 7]) }).textToSpeech,
            }).speechServers,
          ),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testSchemaRequester(app)
    fileStorage = app.get<IFileStorage>(FILE_STORAGE_SERVICE)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /** A tester of a campaign of the agent, with a session in it. */
  const createContext = async (campaignStatus: "active" | "closed" = "active") => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      { agent: { type: "conversation" } },
    )
    await giveAgentAVoice(setup.dataSource, {
      projectId: project.id,
      agentSettingsId: agentSettings.id,
    })
    const campaign = await repositories.reviewCampaignRepository.save(
      reviewCampaignFactory
        .active()
        .transient({ organization, project, agent, agentSettings })
        .build({ status: campaignStatus }),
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
    return { organization, project, agent, agentSettings, agentSession }
  }

  const presignSpeech = (agentParams: {
    organizationId: string
    projectId: string
    agentId: string
  }) =>
    request({
      route: EvalConversationsRoutes.presignSpeech,
      pathParams: agentParams,
      token: "token",
      body: { payload: { mimeType: "audio/webm", size: 4 } },
    })

  it("lets a tester of an active campaign of the agent dictate", async () => {
    const { organization, project, agent } = await createContext()

    const response = await presignSpeech({
      organizationId: organization.id,
      projectId: project.id,
      agentId: agent.id,
    })

    expectSchemaResponse(EvalConversationsRoutes.presignSpeech, response, 201)
  })

  it("refuses a tester whose campaign tests another agent of the project", async () => {
    const { organization, project } = await createContext()
    const otherAgent = await repositories.agentRepository.save(
      agentFactory.transient({ organization, project }).build({ type: "conversation" }),
    )

    const response = await presignSpeech({
      organizationId: organization.id,
      projectId: project.id,
      agentId: otherAgent.id,
    })

    expectResponse(response, 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
  })

  it("refuses a tester once the campaign is closed", async () => {
    const { organization, project, agent } = await createContext("closed")

    const response = await presignSpeech({
      organizationId: organization.id,
      projectId: project.id,
      agentId: agent.id,
    })

    expectResponse(response, 403)
  })

  it("reads a reply of the tester's session aloud", async () => {
    const { organization, project, agent, agentSettings, agentSession } = await createContext()
    const reply = await repositories.agentMessageRepository.save(
      agentMessageFactory
        .assistant()
        .transient({ organization, project, session: agentSession, agentSettings })
        .build({ content: "The Team plan suits five people.", status: "completed" }),
    )

    const response = await request({
      route: EvalConversationsRoutes.getReplySpeechUrl,
      pathParams: {
        organizationId: organization.id,
        projectId: project.id,
        agentId: agent.id,
        agentSessionId: agentSession.id,
        agentMessageId: reply.id,
      },
      token: "token",
      body: { payload: { language: "en" } },
    })

    expectSchemaResponse(EvalConversationsRoutes.getReplySpeechUrl, response, 200)
    await fileStorage.deleteFile(`${organization.id}/${project.id}/reply-speech/${reply.id}.mp3`)
  })
})
