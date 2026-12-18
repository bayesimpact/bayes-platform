import { DeskConversationsRoutes } from "@bayes-platform/desk-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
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
import { createOrganizationWithAgentSession } from "@/domains/organizations/organization.factory"
import { SPEECH_SERVERS } from "@/external/speech/speech.ports"
import { setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../test/request"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../test/schema-request"
import { DeskModule } from "../../desk.module"

const DICTATED_TEXT = "Which plan suits a team of five?"
const REPLY_AUDIO = new Uint8Array([9, 8, 7])

describe("Desk conversations - dictation and reading a reply aloud", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let fileStorage: IFileStorage
  let authSubject = "oidc|123"
  const speechToText = fakeSpeechToText({ text: DICTATED_TEXT })
  const textToSpeech = fakeTextToSpeech({ audio: REPLY_AUDIO })
  const servers = fakeSpeechServers({
    speechToText: speechToText.speechToText,
    textToSpeech: textToSpeech.textToSpeech,
  })

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [DeskModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(SPEECH_SERVERS)
          .useValue(servers.speechServers),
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
    authSubject = "oidc|123"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async ({ withVoice = true }: { withVoice?: boolean } = {}) => {
    const context = await createOrganizationWithAgentSession({
      repositories,
      agentType: "conversation",
      params: { agentSession: { type: "live" } },
    })
    if (withVoice)
      await giveAgentAVoice(setup.dataSource, {
        projectId: context.project.id,
        agentSettingsId: context.agentSettings.id,
      })
    authSubject = context.user.authSubject!
    return context
  }

  type Context = Awaited<ReturnType<typeof createContext>>

  const saveReply = async (context: Context, session: Context["agentSession"]) =>
    repositories.agentMessageRepository.save(
      agentMessageFactory
        .assistant()
        .transient({
          organization: context.organization,
          project: context.project,
          session,
          agentSettings: context.agentSettings,
        })
        .build({ content: "The **Team** plan suits five people.", status: "completed" }),
    )

  it("tells the app which tasks of the voice the agent offers", async () => {
    const { organization, project, agent } = await createContext()

    const response = await request({
      route: DeskConversationsRoutes.getSpeechAvailability,
      pathParams: { organizationId: organization.id, projectId: project.id, agentId: agent.id },
      token: "token",
    })

    expectSchemaResponse(DeskConversationsRoutes.getSpeechAvailability, response, 200)
    expect(response.body.data).toEqual({ dictation: true, readAloud: true })
  })

  it("offers no voice to an agent that picked no speech model", async () => {
    const { organization, project, agent } = await createContext({ withVoice: false })

    const response = await request({
      route: DeskConversationsRoutes.getSpeechAvailability,
      pathParams: { organizationId: organization.id, projectId: project.id, agentId: agent.id },
      token: "token",
    })

    expect(response.body.data).toEqual({ dictation: false, readAloud: false })
    const presignResponse = await request({
      route: DeskConversationsRoutes.presignSpeech,
      pathParams: { organizationId: organization.id, projectId: project.id, agentId: agent.id },
      token: "token",
      body: { payload: { mimeType: "audio/webm", size: 4 } },
    })
    expectResponse(presignResponse, 503)
  })

  it("transcribes a recording the person uploaded, then deletes it", async () => {
    const { organization, project, agent, user } = await createContext()
    const agentParams = {
      organizationId: organization.id,
      projectId: project.id,
      agentId: agent.id,
    }

    const presignResponse = await request({
      route: DeskConversationsRoutes.presignSpeech,
      pathParams: agentParams,
      token: "token",
      body: { payload: { mimeType: "audio/webm", size: 4 } },
    })
    expectSchemaResponse(DeskConversationsRoutes.presignSpeech, presignResponse, 201)
    const { speechDocumentId } = presignResponse.body.data

    // The browser puts the bytes at the signed URL: the test writes them at the same path.
    const recordingPath = `${organization.id}/${project.id}/dictations/${agent.id}/${user.id}/${speechDocumentId}.webm`
    await fileStorage.writeFile({
      storageRelativePath: recordingPath,
      content: new Uint8Array([1, 2, 3, 4]),
      mimeType: "audio/webm",
    })

    const transcribeResponse = await request({
      route: DeskConversationsRoutes.transcribeSpeech,
      pathParams: { ...agentParams, speechDocumentId },
      token: "token",
      body: { payload: { language: "fr-FR" } },
    })

    expectSchemaResponse(DeskConversationsRoutes.transcribeSpeech, transcribeResponse, 200)
    expect(transcribeResponse.body.data).toEqual({ text: DICTATED_TEXT })
    expect(speechToText.calls.at(-1)).toMatchObject({ mimeType: "audio/webm", language: "fr" })
    expect(servers.opened.at(-1)).toMatchObject({ model: "openai/whisper-large-v3-turbo" })
    expect(await fileStorage.fileExists(recordingPath)).toBe(false)
  })

  it("answers 404 for a recording that was never uploaded", async () => {
    const { organization, project, agent } = await createContext()

    const response = await request({
      route: DeskConversationsRoutes.transcribeSpeech,
      pathParams: {
        organizationId: organization.id,
        projectId: project.id,
        agentId: agent.id,
        speechDocumentId: crypto.randomUUID(),
      },
      token: "token",
      body: { payload: { language: "en" } },
    })

    expectResponse(response, 404)
  })

  it("reads a reply of the person's conversation aloud and signs the URL of its audio", async () => {
    const context = await createContext()
    const { organization, project, agent, agentSession } = context
    const reply = await saveReply(context, agentSession)

    const response = await request({
      route: DeskConversationsRoutes.getReplySpeechUrl,
      pathParams: {
        organizationId: organization.id,
        projectId: project.id,
        agentId: agent.id,
        agentSessionId: agentSession.id,
        agentMessageId: reply.id,
      },
      token: "token",
      body: { payload: { language: "en-US" } },
    })

    expectSchemaResponse(DeskConversationsRoutes.getReplySpeechUrl, response, 200)
    const audioPath = `${organization.id}/${project.id}/reply-speech/${reply.id}.mp3`
    expect(response.body.data.url).toContain(audioPath)
    expect(await fileStorage.readFile(audioPath)).toEqual(Buffer.from(REPLY_AUDIO))
    await fileStorage.deleteFile(audioPath)
  })

  it("answers 404 for a reply of another conversation, named under the person's own", async () => {
    const context = await createContext()
    const { organization, project, agent, agentSession, user } = context
    const otherSession = await repositories.conversationAgentSessionRepository.save(
      conversationAgentSessionFactory
        .transient({ organization, project, user, agent })
        .build({ type: "live" }),
    )
    const otherReply = await saveReply(context, otherSession)

    const response = await request({
      route: DeskConversationsRoutes.getReplySpeechUrl,
      pathParams: {
        organizationId: organization.id,
        projectId: project.id,
        agentId: agent.id,
        agentSessionId: agentSession.id,
        agentMessageId: otherReply.id,
      },
      token: "token",
      body: { payload: { language: "en" } },
    })

    expectResponse(response, 404)
  })
})
