import { SpeechModel } from "@bayes-platform/api-contracts"
import { StudioConversationsRoutes } from "@bayes-platform/studio-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { conversationAgentSessionFactory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.factory"
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import { agentMessageFactory } from "@/domains/agents/shared/agent-session-messages/agent-messages.factory"
import {
  FILE_STORAGE_SERVICE,
  type IFileStorage,
} from "@/domains/documents/storage/file-storage.interface"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { addMemberByEmailToProject } from "@/domains/projects/memberships/project-membership.factory"
import { ProjectModel } from "@/external/llm/workspace-models/project-model.entity"
import { SPEECH_SERVERS } from "@/external/speech/speech.ports"
import { setupUserGuardForTesting } from "../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../../test/request"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../../test/schema-request"
import { PlaygroundSpeechModule } from "../playground-speech.module"
import { fakeSpeechServers, fakeSpeechToText, fakeTextToSpeech } from "../speech.test-fakes"

const DICTATED_TEXT = "Which plan suits a team of five?"
const REPLY_AUDIO = new Uint8Array([9, 8, 7])
const OWNER_AUTH_SUBJECT = "oidc|owner"

describe("Playground conversations - dictation and reading a reply aloud", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let fileStorage: IFileStorage
  let authSubject = OWNER_AUTH_SUBJECT
  const speechToText = fakeSpeechToText({ text: DICTATED_TEXT })
  const textToSpeech = fakeTextToSpeech({ audio: REPLY_AUDIO })
  const servers = fakeSpeechServers({
    speechToText: speechToText.speechToText,
    textToSpeech: textToSpeech.textToSpeech,
  })

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [PlaygroundSpeechModule],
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
    authSubject = OWNER_AUTH_SUBJECT
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /**
   * An agent whose version 1, in production, has no voice, and whose draft, version 2, dictates
   * with Whisper and reads aloud with the test voice. Its workspace turns Whisper on. The
   * playground is open to project owners and admins only: an owner calls the routes.
   */
  const createContext = async () => {
    const context = await createOrganizationWithAgent(repositories)
    const { organization, project, agent } = context
    const { addedUser: owner } = await addMemberByEmailToProject({
      repositories,
      organization,
      project,
      user: { email: "owner@example.com", authSubject: OWNER_AUTH_SUBJECT },
      projectMembership: { roleKeys: ["project_owner"] },
    })
    await setup.dataSource.getRepository(ProjectModel).save({
      projectId: project.id,
      model: SpeechModel.WhisperLargeV3Turbo,
      enabled: true,
    })
    const draft = await repositories.agentSettingsRepository.save(
      agentSettingsFactory.transient({ organization, project, agent }).draft().build({
        revision: 2,
        dictationModel: SpeechModel.WhisperLargeV3Turbo,
        readAloudModel: SpeechModel._MockSynthesis,
      }),
    )
    const agentSession = await repositories.conversationAgentSessionRepository.save(
      conversationAgentSessionFactory
        .transient({ organization, project, user: owner, agent })
        .playground()
        .build(),
    )
    const agentParams = {
      organizationId: organization.id,
      projectId: project.id,
      agentId: agent.id,
    }
    return { ...context, owner, draft, agentSession, agentParams }
  }

  type Context = Awaited<ReturnType<typeof createContext>>

  const getAvailability = (context: Context, query?: Record<string, string>) =>
    request({
      route: StudioConversationsRoutes.getSpeechAvailabilityAtRevision,
      pathParams: context.agentParams,
      token: "token",
      query,
    })

  it("follows the newest settings, the draft first, when no revision is asked", async () => {
    const context = await createContext()

    const response = await getAvailability(context)

    expectSchemaResponse(StudioConversationsRoutes.getSpeechAvailabilityAtRevision, response, 200)
    expect(response.body.data).toEqual({ dictation: true, readAloud: true })
  })

  it("follows the revision asked: the draft with a voice, the version in production without", async () => {
    const context = await createContext()

    const draftResponse = await getAvailability(context, { agentSettingsRevision: "2" })
    const productionResponse = await getAvailability(context, { agentSettingsRevision: "1" })

    expect(draftResponse.body.data).toEqual({ dictation: true, readAloud: true })
    expect(productionResponse.body.data).toEqual({ dictation: false, readAloud: false })
  })

  it("offers no voice for a revision the agent does not have", async () => {
    const context = await createContext()

    const response = await getAvailability(context, { agentSettingsRevision: "9" })

    expect(response.body.data).toEqual({ dictation: false, readAloud: false })
  })

  it("answers 403 to a member who is not an owner or an admin of the project", async () => {
    const context = await createContext()
    await addMemberByEmailToProject({
      repositories,
      organization: context.organization,
      project: context.project,
      user: { email: "member@example.com", authSubject: "oidc|member" },
      projectMembership: { roleKeys: ["project_member"] },
    })
    authSubject = "oidc|member"

    const response = await getAvailability(context)

    expectResponse(response, 403)
  })

  it("transcribes a dictation with the voice of the revision asked, then deletes it", async () => {
    const context = await createContext()
    const { organization, project, agent, owner, agentParams } = context

    const refusedResponse = await request({
      route: StudioConversationsRoutes.presignSpeechAtRevision,
      pathParams: agentParams,
      token: "token",
      query: { agentSettingsRevision: "1" },
      body: { payload: { mimeType: "audio/webm", size: 4 } },
    })
    expectResponse(refusedResponse, 503)

    const presignResponse = await request({
      route: StudioConversationsRoutes.presignSpeechAtRevision,
      pathParams: agentParams,
      token: "token",
      query: { agentSettingsRevision: "2" },
      body: { payload: { mimeType: "audio/webm", size: 4 } },
    })
    expectSchemaResponse(StudioConversationsRoutes.presignSpeechAtRevision, presignResponse, 201)
    const { speechDocumentId } = presignResponse.body.data

    // The browser puts the bytes at the signed URL: the test writes them at the same path.
    const recordingPath = `${organization.id}/${project.id}/dictations/${agent.id}/${owner.id}/${speechDocumentId}.webm`
    await fileStorage.writeFile({
      storageRelativePath: recordingPath,
      content: new Uint8Array([1, 2, 3, 4]),
      mimeType: "audio/webm",
    })

    const transcribeResponse = await request({
      route: StudioConversationsRoutes.transcribeSpeechAtRevision,
      pathParams: { ...agentParams, speechDocumentId },
      token: "token",
      query: { agentSettingsRevision: "2" },
      body: { payload: { language: "fr-FR" } },
    })

    expectSchemaResponse(
      StudioConversationsRoutes.transcribeSpeechAtRevision,
      transcribeResponse,
      200,
    )
    expect(transcribeResponse.body.data).toEqual({ text: DICTATED_TEXT })
    expect(servers.opened.at(-1)).toMatchObject({ model: "openai/whisper-large-v3-turbo" })
    expect(await fileStorage.fileExists(recordingPath)).toBe(false)
  })

  it("reads a reply of the person's playground conversation aloud with the voice of the newest settings", async () => {
    const context = await createContext()
    const { organization, project, agentSession, agentParams, draft } = context
    const reply = await repositories.agentMessageRepository.save(
      agentMessageFactory
        .assistant()
        .transient({ organization, project, session: agentSession, agentSettings: draft })
        .build({ content: "The **Team** plan suits five people.", status: "completed" }),
    )
    const replyParams = {
      ...agentParams,
      agentSessionId: agentSession.id,
      agentMessageId: reply.id,
    }

    const refusedResponse = await request({
      route: StudioConversationsRoutes.getReplySpeechUrlAtRevision,
      pathParams: replyParams,
      token: "token",
      query: { agentSettingsRevision: "1" },
      body: { payload: { language: "en-US" } },
    })
    expectResponse(refusedResponse, 503)

    const response = await request({
      route: StudioConversationsRoutes.getReplySpeechUrlAtRevision,
      pathParams: replyParams,
      token: "token",
      body: { payload: { language: "en-US" } },
    })

    expectSchemaResponse(StudioConversationsRoutes.getReplySpeechUrlAtRevision, response, 200)
    const audioPath = `${organization.id}/${project.id}/reply-speech/${reply.id}.mp3`
    expect(response.body.data.url).toContain(audioPath)
    expect(await fileStorage.readFile(audioPath)).toEqual(Buffer.from(REPLY_AUDIO))
    await fileStorage.deleteFile(audioPath)
  })

  it("answers 404 for the reply of a conversation that is not a playground one", async () => {
    const context = await createContext()
    const { organization, project, agent, owner, agentParams, draft } = context
    const liveSession = await repositories.conversationAgentSessionRepository.save(
      conversationAgentSessionFactory
        .transient({ organization, project, user: owner, agent })
        .build({ type: "live" }),
    )
    const reply = await repositories.agentMessageRepository.save(
      agentMessageFactory
        .assistant()
        .transient({ organization, project, session: liveSession, agentSettings: draft })
        .build({ content: "The **Team** plan suits five people.", status: "completed" }),
    )

    const response = await request({
      route: StudioConversationsRoutes.getReplySpeechUrlAtRevision,
      pathParams: { ...agentParams, agentSessionId: liveSession.id, agentMessageId: reply.id },
      token: "token",
      body: { payload: { language: "en" } },
    })

    expectResponse(response, 404)
  })
})
